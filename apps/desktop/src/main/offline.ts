import type { ApiRequestInit, ApiResponse } from "@vysesystem/api-client"
import {
    createSaleSchema,
    discountProblem,
    isValidQuantity,
    lineTotal,
    matchesProductCode,
    resolvePayments,
    toCents,
    toQuantity,
    type CreateSaleInput,
} from "@vysesystem/schemas"
import type { CashRegisterDetails, Paginated, Product, PublicUser, Sale } from "@vysesystem/types"
import type { OfflineState, SyncedSale } from "../shared/bridge"
import type { Store } from "./store"

const QUEUE_FILE = "offline-sales"
const CACHE_FILE = "offline-cache"
const CATALOG_PAGE_SIZE = 100
const CATALOG_MAX_AGE_MS = 10 * 60 * 1000
const MAX_SYNCED = 10

type QueuedSale = {
    // A mesma chave de idempotência da tentativa online: se o servidor chegou a gravar a venda, reenviar não duplica
    id: string
    userId: string
    userName: string
    companyId: string
    companyName: string
    body: CreateSaleInput
    sale: Sale
    // Recusa do servidor (ex.: estoque insuficiente). A venda continua guardada até alguém resolver
    error?: string
}

type Cache = {
    user?: PublicUser
    catalog?: { companyId: string, syncedAt: string, products: Product[] }
    cashRegister?: { userId: string, companyId: string, value: CashRegisterDetails | null }
}

interface OfflineDeps {
    send: (path: string, init?: ApiRequestInit) => Promise<ApiResponse>
    store: Store
    hasSession: () => boolean
    endSession: () => void
    onChange: (state: OfflineState) => void
    now?: () => Date
}

// Sem resposta, ou servidor fora do ar atrás do proxy
const isUnreachable = (status: number) => [0, 502, 503, 504].includes(status)
const ok = (data: unknown, status = 200): ApiResponse => ({ ok: true, status, data })
const refuse = (status: number, message: string): ApiResponse => ({ ok: false, status, data: { message } })
const messageOf = (res: ApiResponse) => (res.data as { message?: string } | null)?.message ?? `Erro ${res.status}`
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

// Mantém o caixa vendendo sem o servidor. Fica entre a página e a API: com conexão, só observa as respostas e guarda
// o usuário e o catálogo; sem conexão, responde com o que guardou e põe as vendas numa fila em disco
export function createOffline({ send, store, hasSession, endSession, onChange, now = () => new Date() }: OfflineDeps) {
    let queue = store.read<{ sales: QueuedSale[] }>(QUEUE_FILE)?.sales ?? []
    let cache = store.read<Cache>(CACHE_FILE) ?? {}
    let online = true
    let synced: SyncedSale[] = []
    let syncing: Promise<void> | null = null
    let refreshing: Promise<void> | null = null

    const isMine = (entry: QueuedSale) => entry.userId === cache.user?.id && entry.companyId === cache.user.activeCompanyId

    function getState(): OfflineState {
        return {
            online,
            catalogSyncedAt: cache.catalog?.syncedAt,
            synced,
            sales: queue.map(entry => ({
                id: entry.id,
                createdAt: String(entry.sale.createdAt),
                total: entry.sale.total,
                description: entry.sale.items.map(item => item.productName).join(", "),
                error: entry.error,
                // A venda entra no caixa e na auditoria de quem a fez: só sai com esse usuário nessa empresa
                waitingFor: isMine(entry) ? undefined : `${entry.userName} (${entry.companyName})`,
            })),
        }
    }

    const notify = () => onChange(getState())

    function setOnline(value: boolean) {
        if (online === value) return
        online = value
        notify()
    }

    function saveQueue(next: QueuedSale[]) {
        store.write(QUEUE_FILE, { sales: next })
        queue = next
        notify()
    }

    // O cache é só conveniência: falhar ao gravá-lo não pode derrubar uma resposta que deu certo
    function saveCache(next: Cache) {
        cache = next
        try {
            store.write(CACHE_FILE, cache)
        } catch (error) {
            console.error("[OFFLINE] Não foi possível guardar o cache", error)
        }
    }

    function forgetUser() {
        cache = {}
        store.remove(CACHE_FILE)
        notify()
    }

    function rememberUser(user: PublicUser) {
        const sameCompany = cache.catalog?.companyId === user.activeCompanyId
        const sameUser = cache.user?.id === user.id && cache.user.activeCompanyId === user.activeCompanyId
        saveCache({ user, catalog: sameCompany ? cache.catalog : undefined, cashRegister: sameUser ? cache.cashRegister : undefined })
        notify()
    }

    // Quanto de cada produto já saiu em vendas que o servidor ainda não conhece
    function pendingQuantity(productId: string) {
        return queue
            .filter(entry => entry.companyId === cache.user?.activeCompanyId)
            .flatMap(entry => entry.sale.items)
            .reduce((sum, item) => item.productId === productId ? toQuantity(sum + item.quantity) : sum, 0)
    }

    function localProducts(): Product[] | null {
        if (!cache.catalog || cache.catalog.companyId !== cache.user?.activeCompanyId) return null
        return cache.catalog.products.map(product => ({
            ...product,
            quantityInStock: Math.max(0, toQuantity(product.quantityInStock - pendingQuantity(product.id))),
        }))
    }

    // Mesma ordem da API: o código exato primeiro e o resto por código
    function searchProducts(products: Product[], params: URLSearchParams): Paginated<Product> {
        const term = params.get("q")?.trim() ?? ""
        const matches = products.filter(product => !term || matchesProductCode(product, term) || fold(product.name).includes(fold(term)))
        matches.sort((a, b) => Number(matchesProductCode(b, term)) - Number(matchesProductCode(a, term)) || a.code - b.code)

        const pageSize = Math.min(Math.max(Number(params.get("pageSize")) || 20, 1), CATALOG_PAGE_SIZE)
        const page = Math.max(Number(params.get("page")) || 1, 1)
        return {
            items: matches.slice((page - 1) * pageSize, page * pageSize),
            total: matches.length,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(matches.length / pageSize)),
        }
    }

    // Confere aqui o que a API conferiria: uma venda recusada depois, com o cliente longe, é bem pior
    function queueSale(rawBody: string | undefined, unreachable: ApiResponse): ApiResponse {
        const { user } = cache
        const company = user?.companies.find(entry => entry.id === user.activeCompanyId)
        const products = localProducts()
        if (!user || !company || !products || !hasSession()) return unreachable

        let input: CreateSaleInput
        try {
            input = JSON.parse(rawBody ?? "") as CreateSaleInput
        } catch {
            return refuse(400, "Corpo inválido")
        }
        if (!input.idempotencyKey) return unreachable
        if (input.status === "PENDING") return refuse(0, "Sem conexão: só vendas concluídas podem ser guardadas")

        const existing = queue.find(entry => entry.id === input.idempotencyKey)
        if (existing) return ok(existing.sale, 202)

        const createdAt = now().toISOString()
        const parsed = createSaleSchema.safeParse({ ...input, offline: { createdAt, companyId: company.id } })
        if (!parsed.success) return refuse(400, parsed.error.issues[0]?.message ?? "Venda inválida")
        const { data } = parsed

        const tendered = data.payments ?? []
        if (tendered.some(payment => payment.method === "STORE_CREDIT") || data.paymentMethod === "STORE_CREDIT") {
            return refuse(0, "Sem conexão não dá para conferir o limite do cliente: escolha outra forma ou tente de novo quando ela voltar")
        }

        const items: Sale["items"] = []
        const taken = new Map<string, number>()
        for (const item of data.items) {
            const product = products.find(entry => entry.id === item.productId)
            if (!product) return refuse(404, "Produto não encontrado no catálogo guardado neste computador")
            if (!isValidQuantity(item.quantity, product.unit)) return refuse(400, `${product.name} é vendido em ${product.unit}: use uma quantidade inteira`)
            const total = toQuantity((taken.get(product.id) ?? 0) + item.quantity)
            if (total > product.quantityInStock) return refuse(409, `Estoque insuficiente de ${product.name}`)
            taken.set(product.id, total)

            const unitPrice = item.unitPrice ?? product.finalPrice
            items.push({ productId: product.id, productName: product.name, unit: product.unit, quantity: item.quantity, unitPrice, total: lineTotal(unitPrice, item.quantity) })
        }

        const subtotal = toCents(items.reduce((sum, item) => sum + item.total, 0))
        const discount = toCents(data.discount)
        const problem = discountProblem(subtotal, discount, company.maxDiscountPercent)
        if (problem) return refuse(400, problem)
        const total = toCents(subtotal - discount)
        const payment = resolvePayments(total, data.payments ?? [{ method: data.paymentMethod ?? "MONEY", amount: total }])
        if (!payment.ok) return refuse(400, payment.error)

        const sale: Sale = {
            id: input.idempotencyKey,
            subtotal,
            discount,
            total,
            paymentMethod: payment.primaryMethod,
            payments: payment.payments,
            change: payment.change,
            refundedTotal: 0,
            returns: [],
            cashierId: data.cashierId ?? "",
            items,
            status: "COMPLETED",
            offline: true,
            // Como na resposta da API, a data viaja em texto
            createdAt: createdAt as unknown as Date,
        }

        try {
            saveQueue([...queue, {
                id: sale.id,
                userId: user.id,
                userName: user.name,
                companyId: company.id,
                companyName: company.name,
                sale,
                // O preço cobrado vai gravado: o cadastro pode mudar antes de a conexão voltar
                body: {
                    ...input,
                    items: items.map(item => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice })),
                    offline: { createdAt, companyId: company.id },
                },
            }])
        } catch (error) {
            console.error("[OFFLINE] Não foi possível guardar a venda", error)
            return refuse(0, "Sem conexão, e não foi possível guardar a venda neste computador. Ela NÃO foi registrada.")
        }
        return ok(sale, 202)
    }

    function respondOffline(url: URL, method: string, init: ApiRequestInit | undefined, unreachable: ApiResponse): ApiResponse {
        const route = `${method} ${url.pathname}`

        if (route === "GET /api/me" && hasSession() && cache.user) return ok(cache.user)
        if (route === "GET /api/products") {
            const products = localProducts()
            if (products) return ok(searchProducts(products, url.searchParams))
        }
        if (route === "GET /api/cash-registers/current" && cache.cashRegister) return ok(cache.cashRegister.value)
        if (route === "POST /api/sales") return queueSale(init?.body, unreachable)
        if (route === "POST /api/auth/logout") {
            // O servidor não fica sabendo, mas este computador esquece a sessão
            endSession()
            forgetUser()
            return ok({ success: true })
        }
        return unreachable
    }

    function observe(url: URL, method: string, res: ApiResponse) {
        const route = `${method} ${url.pathname}`

        if (route === "GET /api/me" && res.status === 401) return forgetUser()
        if (!res.ok) return
        if (route === "GET /api/me" || route === "POST /api/auth/login") {
            rememberUser(res.data as PublicUser)
            void refreshCatalog()
        } else if (route === "POST /api/auth/logout") {
            forgetUser()
        } else if (route === "GET /api/cash-registers/current" && cache.user?.activeCompanyId) {
            saveCache({ ...cache, cashRegister: { userId: cache.user.id, companyId: cache.user.activeCompanyId, value: res.data as CashRegisterDetails | null } })
        } else if (route === "GET /api/products" && cache.catalog) {
            // Só na memória: o catálogo inteiro é regravado na próxima atualização
            const fresh = new Map((res.data as Paginated<Product>).items.map(product => [product.id, product]))
            cache = { ...cache, catalog: { ...cache.catalog, products: cache.catalog.products.map(product => fresh.get(product.id) ?? product) } }
        }
    }

    async function handle(path: string, init?: ApiRequestInit): Promise<ApiResponse> {
        const url = new URL(path, "http://localhost")
        const method = (init?.method ?? "GET").toUpperCase()
        const res = await send(path, init)

        if (isUnreachable(res.status)) {
            setOnline(false)
            return respondOffline(url, method, init, res)
        }

        const wasOffline = !online
        setOnline(true)
        observe(url, method, res)
        if (wasOffline) void sync()
        return res
    }

    // Reenvia a fila, na ordem em que as vendas aconteceram. As recusadas só voltam a ser tentadas a pedido
    function sync(includeFailed = false): Promise<void> {
        syncing ??= runSync(includeFailed).finally(() => {
            syncing = null
        })
        return syncing
    }

    async function runSync(includeFailed: boolean) {
        if (!hasSession()) return
        let sent = 0
        for (const entry of queue.filter(item => isMine(item) && (includeFailed || !item.error))) {
            // Pode ter saído da fila enquanto as anteriores eram enviadas
            if (!queue.some(item => item.id === entry.id)) continue
            const res = await send("/api/sales", { method: "POST", body: JSON.stringify(entry.body) })
            if (isUnreachable(res.status)) {
                setOnline(false)
                break
            }
            setOnline(true)
            // Sessão expirada ou limite de requisições: não é culpa da venda, tenta mais tarde
            if (res.status === 401 || res.status === 429) break

            if (res.ok) {
                sent += 1
                synced = [...synced, { id: entry.id, sale: res.data as Sale }].slice(-MAX_SYNCED)
                saveQueue(queue.filter(item => item.id !== entry.id))
            } else {
                saveQueue(queue.map(item => item.id === entry.id ? { ...item, error: messageOf(res) } : item))
            }
        }
        if (sent > 0) await refreshCatalog(true)
    }

    // Baixa o catálogo inteiro da empresa ativa, página por página
    function refreshCatalog(force = false): Promise<void> {
        const age = cache.catalog ? now().getTime() - new Date(cache.catalog.syncedAt).getTime() : Infinity
        if (!force && age < CATALOG_MAX_AGE_MS) return Promise.resolve()
        refreshing ??= runRefresh().catch(error => console.error("[OFFLINE] Falha ao baixar o catálogo", error)).finally(() => {
            refreshing = null
        })
        return refreshing
    }

    async function runRefresh() {
        const companyId = cache.user?.activeCompanyId
        if (!companyId) return
        const products = new Map<string, Product>()
        for (let page = 1, totalPages = 1; page <= totalPages; page++) {
            const res = await send(`/api/products?page=${page}&pageSize=${CATALOG_PAGE_SIZE}`)
            if (!res.ok) return
            const data = res.data as Paginated<Product>
            data.items.forEach(product => products.set(product.id, product))
            totalPages = data.totalPages
        }
        // Trocou de usuário ou de empresa no meio do caminho: estes produtos já não servem
        if (cache.user?.activeCompanyId !== companyId) return
        saveCache({ ...cache, catalog: { companyId, syncedAt: now().toISOString(), products: [...products.values()] } })
        notify()
    }

    // Chamado de tempos em tempos: descobre se a conexão voltou, esvazia a fila e renova o catálogo
    async function tick() {
        if (!hasSession() || !cache.user) return
        if (!online) await handle("/api/me")
        if (!online) return
        if (queue.some(entry => isMine(entry) && !entry.error)) await sync()
        await refreshCatalog()
    }

    // Só vendas recusadas podem ser descartadas, e não no meio de um reenvio: ela pode estar sendo aceita agora
    function discard(id: string) {
        const entry = queue.find(item => item.id === id)
        if (syncing || !entry?.error) return false
        saveQueue(queue.filter(item => item.id !== id))
        return true
    }

    return { handle, getState, retry: () => sync(true), discard, tick }
}
