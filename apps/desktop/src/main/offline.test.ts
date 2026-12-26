import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ApiRequestInit, ApiResponse } from "@vysesystem/api-client"
import type { Paginated, Product, PublicUser, Sale } from "@vysesystem/types"
import type { OfflineState } from "../shared/bridge"
import { createOffline } from "./offline"
import { memoryStore } from "./testing"

const KEY = "7b0c5a52-4a3e-4a53-9a5e-2f0f3f7d1c01"
const OTHER_KEY = "7b0c5a52-4a3e-4a53-9a5e-2f0f3f7d1c02"

const user = {
    id: "u1", name: "Ana", username: "ana", email: "ana@loja.com", activeCompanyId: "c1", activeRole: "CASHIER",
    companies: [{ id: "c1", name: "Loja", maxDiscountPercent: 10 }, { id: "c2", name: "Filial", maxDiscountPercent: 10 }],
} as unknown as PublicUser

function product(id: string, code: number, name: string, extra: Partial<Product> = {}): Product {
    return { id, code, name, finalPrice: 10, unitCost: 5, quantityInStock: 5, minStock: 0, weight: 0, ncm: "", cfop: "", icmsSituation: "", icmsOrigin: 0, unit: "UN", createdAt: "2026-01-01" as unknown as Date, ...extra }
}

const catalog = [
    product("p1", 1, "Café torrado", { barcode: "7891000100103" }),
    product("p2", 2, "Queijo minas", { unit: "KG", finalPrice: 39.9, quantityInStock: 2 }),
]

const down: ApiResponse = { ok: false, status: 0, data: { message: "Não foi possível conectar" } }
const json = (data: unknown, status = 200): ApiResponse => ({ ok: status < 400, status, data })

// Servidor de mentira: responde ao que o caixa pede e registra as vendas que recebeu
function setup(store = memoryStore()) {
    const server = {
        up: true,
        user,
        products: catalog,
        sales: [] as Record<string, unknown>[],
        saleResponse: null as ApiResponse | null,
    }
    const send = vi.fn(async (path: string, init?: ApiRequestInit): Promise<ApiResponse> => {
        if (!server.up) return down
        const url = new URL(path, "http://localhost")
        switch (`${init?.method ?? "GET"} ${url.pathname}`) {
            case "GET /api/me":
            case "POST /api/auth/login":
                return json(server.user)
            case "GET /api/products": {
                const page = Number(url.searchParams.get("page") ?? 1)
                return json({ items: server.products.slice((page - 1) * 100, page * 100), total: server.products.length, page, pageSize: 100, totalPages: Math.max(1, Math.ceil(server.products.length / 100)) })
            }
            case "GET /api/cash-registers/current":
                return json({ id: "r1", number: 7 })
            case "POST /api/sales": {
                if (server.saleResponse) return server.saleResponse
                const body = JSON.parse(init!.body!)
                server.sales.push(body)
                return json({ id: `s${server.sales.length}`, number: 100 + server.sales.length }, 201)
            }
            default:
                return json({ success: true })
        }
    })
    const states: OfflineState[] = []
    const session = { active: true }
    const offline = createOffline({
        send,
        store,
        hasSession: () => session.active,
        endSession: () => { session.active = false },
        onChange: state => states.push(state),
    })
    return { offline, server, send, states, session, store }
}

const post = (body: object) => ({ method: "POST", body: JSON.stringify(body) })
const saleBody = (extra: object = {}) => ({
    items: [{ productId: "p1", quantity: 2, unitPrice: 10 }],
    payments: [{ method: "MONEY", amount: 50 }],
    idempotencyKey: KEY,
    ...extra,
})

// Entra com conexão, espera o catálogo e derruba o servidor
async function goOffline(context = setup()) {
    await context.offline.handle("/api/me")
    await vi.waitFor(() => expect(context.offline.getState().catalogSyncedAt).toBeDefined())
    await context.offline.handle("/api/cash-registers/current")
    context.server.up = false
    return context
}

describe("caixa sem conexão", () => {
    let context: Awaited<ReturnType<typeof goOffline>>
    beforeEach(async () => {
        context = await goOffline()
    })

    it("com conexão, só repassa as respostas", async () => {
        context.server.up = true
        const res = await context.offline.handle("/api/sales", post(saleBody()))
        expect(res).toMatchObject({ status: 201, data: { number: 101 } })
        expect(context.offline.getState().sales).toHaveLength(0)
    })

    it("responde usuário e caixa guardados e avisa que está sem conexão", async () => {
        expect(await context.offline.handle("/api/me")).toMatchObject({ ok: true, data: { id: "u1" } })
        expect(await context.offline.handle("/api/cash-registers/current")).toMatchObject({ ok: true, data: { number: 7 } })
        expect(context.states.at(-1)?.online).toBe(false)
    })

    it("não inventa resposta para o que não tem guardado", async () => {
        expect(await context.offline.handle("/api/clients?q=ana")).toEqual(down)
        expect(await context.offline.handle("/api/cash-registers", post({ openingAmount: 0 }))).toEqual(down)
    })

    it.each([
        ["1", ["p1"]],
        ["7891000100103", ["p1"]],
        ["cafe", ["p1"]],
        ["queijo+minas", ["p2"]],
        ["", ["p1", "p2"]],
        ["999", []],
    ])("busca %j no catálogo guardado", async (term, ids) => {
        const res = await context.offline.handle(`/api/products?q=${term}&pageSize=50`)
        expect((res.data as Paginated<Product>).items.map(item => item.id)).toEqual(ids)
    })

    it("guarda a venda com troco, baixa o estoque local e não aceita vender mais do que há", async () => {
        const res = await context.offline.handle("/api/sales", post(saleBody()))
        expect(res).toMatchObject({ ok: true, status: 202, data: { id: KEY, total: 20, change: 30, offline: true, payments: [{ method: "MONEY", amount: 20 }] } })
        expect((res.data as Sale).number).toBeUndefined()

        const products = await context.offline.handle("/api/products?q=1")
        expect((products.data as Paginated<Product>).items[0].quantityInStock).toBe(3)
        expect(await context.offline.handle("/api/sales", post(saleBody({ idempotencyKey: OTHER_KEY, items: [{ productId: "p1", quantity: 4 }] })))).toMatchObject({ ok: false, status: 409 })
        expect(context.offline.getState().sales).toHaveLength(1)
    })

    it("a mesma chave não entra duas vezes na fila", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        await context.offline.handle("/api/sales", post(saleBody()))
        expect(context.offline.getState().sales).toHaveLength(1)
    })

    it("vende por peso", async () => {
        const res = await context.offline.handle("/api/sales", post(saleBody({ items: [{ productId: "p2", quantity: 0.35 }], payments: [{ method: "PIX", amount: 13.97 }] })))
        expect(res).toMatchObject({ ok: true, data: { total: 13.97, items: [{ unit: "KG", quantity: 0.35 }] } })
    })

    it.each([
        ["fiado", { payments: [{ method: "STORE_CREDIT", amount: 20 }], customerId: "x" }],
        ["desconto acima do limite", { discount: 5 }],
        ["pagamento que não cobre o total", { payments: [{ method: "PIX", amount: 5 }] }],
        ["fração de produto por unidade", { items: [{ productId: "p1", quantity: 0.5 }] }],
        ["produto desconhecido", { items: [{ productId: "p9", quantity: 1 }] }],
        ["venda pendente", { status: "PENDING" }],
        ["venda sem chave", { idempotencyKey: undefined }],
    ])("recusa %s", async (_label, extra) => {
        expect((await context.offline.handle("/api/sales", post(saleBody(extra)))).ok).toBe(false)
        expect(context.offline.getState().sales).toHaveLength(0)
    })

    it("se não consegue gravar no disco, diz que a venda não foi registrada", async () => {
        context.store.failWrites = true
        const res = await context.offline.handle("/api/sales", post(saleBody()))
        expect(res).toMatchObject({ ok: false, data: { message: expect.stringContaining("NÃO foi registrada") } })
        expect(context.offline.getState().sales).toHaveLength(0)
    })

    it("envia a fila quando a conexão volta, com a mesma chave, o preço cobrado e a hora da venda", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        context.server.up = true
        context.server.products = [product("p1", 1, "Café torrado", { finalPrice: 12, quantityInStock: 3 })]
        await context.offline.tick()
        await vi.waitFor(() => expect(context.offline.getState().sales).toHaveLength(0))

        expect(context.server.sales).toHaveLength(1)
        expect(context.server.sales[0]).toMatchObject({
            idempotencyKey: KEY,
            items: [{ productId: "p1", quantity: 2, unitPrice: 10 }],
            payments: [{ method: "MONEY", amount: 50 }],
            offline: { companyId: "c1", createdAt: expect.any(String) },
        })
        expect(context.offline.getState()).toMatchObject({ online: true, synced: [{ id: KEY, sale: { number: 101 } }] })
    })

    it("a fila sobrevive a fechar e abrir o app", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        const reopened = setup(context.store)
        expect(reopened.offline.getState().sales).toMatchObject([{ id: KEY, total: 20 }])
        await reopened.offline.retry()
        expect(reopened.server.sales).toHaveLength(1)
        expect(reopened.offline.getState().sales).toHaveLength(0)
    })

    it("mantém a venda recusada com o motivo, sem insistir sozinho, até reenviar ou descartar", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        context.server.up = true
        context.server.saleResponse = json({ message: "Estoque insuficiente de Café torrado" }, 409)
        await context.offline.retry()
        expect(context.offline.getState().sales).toMatchObject([{ error: "Estoque insuficiente de Café torrado" }])

        context.server.saleResponse = null
        await context.offline.tick()
        expect(context.server.sales).toHaveLength(0)
        await context.offline.retry()
        expect(context.server.sales).toHaveLength(1)
        expect(context.offline.getState().sales).toHaveLength(0)
    })

    it("só deixa descartar venda recusada", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        expect(context.offline.discard(KEY)).toBe(false)
        context.server.up = true
        context.server.saleResponse = json({ message: "não" }, 409)
        await context.offline.retry()
        expect(context.offline.discard(KEY)).toBe(true)
        expect(context.offline.getState().sales).toHaveLength(0)
    })

    it.each([401, 429, 503])("resposta %i não marca a venda como recusada", async (status) => {
        await context.offline.handle("/api/sales", post(saleBody()))
        context.server.up = true
        context.server.saleResponse = json({ message: "depois" }, status)
        await context.offline.retry()
        expect(context.offline.getState().sales).toMatchObject([{ id: KEY, error: undefined }])
    })

    it("não envia a venda de um operador no login de outro", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        context.server.up = true
        context.server.user = { ...user, id: "u2", name: "Bia" }
        await context.offline.handle("/api/auth/login", post({}))
        await context.offline.retry()
        expect(context.server.sales).toHaveLength(0)
        expect(context.offline.getState().sales).toMatchObject([{ waitingFor: "Ana (Loja)" }])
    })

    it("nem com outra empresa ativa, e descarta o catálogo da anterior", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        context.server.up = true
        context.server.user = { ...user, activeCompanyId: "c2" }
        context.server.products = [product("p7", 7, "Pneu")]
        await context.offline.handle("/api/me")
        await context.offline.retry()
        expect(context.server.sales).toHaveLength(0)
        await vi.waitFor(() => expect(context.offline.getState().catalogSyncedAt).toBeDefined())
        context.server.up = false
        const res = await context.offline.handle("/api/products")
        expect((res.data as Paginated<Product>).items.map(item => item.id)).toEqual(["p7"])
    })

    it("sair sem conexão esquece a sessão e o usuário, mas não as vendas", async () => {
        await context.offline.handle("/api/sales", post(saleBody()))
        expect((await context.offline.handle("/api/auth/logout", { method: "POST" })).ok).toBe(true)
        expect(context.session.active).toBe(false)
        expect(await context.offline.handle("/api/me")).toEqual(down)
        expect(context.offline.getState().sales).toHaveLength(1)
    })

    it("baixa todas as páginas do catálogo", async () => {
        const big = setup()
        big.server.products = Array.from({ length: 250 }, (_, index) => product(`x${index}`, index + 1, `Item ${index + 1}`))
        await goOffline(big)
        const res = await big.offline.handle("/api/products?q=Item+250")
        expect((res.data as Paginated<Product>).items.map(item => item.code)).toEqual([250])
    })
})
