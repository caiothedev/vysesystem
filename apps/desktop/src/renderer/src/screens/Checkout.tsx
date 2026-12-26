import { useEffect, useRef, useState } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Client, Product, PublicUser, Sale } from "@vysesystem/types"
import type { OfflineState, ThermalPrinter } from "../../../shared/bridge"
import { createSale, emitInvoice, getProducts, logout } from "@vysesystem/api-client"
import { allowsFraction, discountProblem, formatQuantity, lineTotal, matchesProductCode, maxDiscount, toCents, toQuantity } from "@vysesystem/schemas"
import { formatCurrency, localDate, parseNumber } from "@/format"
import CreditFields from "@/components/CreditFields"
import PendingSales from "@/components/PendingSales"
import QuantityInput from "@/components/QuantityInput"
import Receipt from "@/components/Receipt"
import PaymentLines, { newPaymentLine, resolveLines, toTendered, type PaymentLine } from "@/components/PaymentLines"
import CashRegisterBar, { fieldClass } from "@/components/CashRegister"
import { cashQueryKey, clientsQueryKey, meQueryKey, productsQueryKey } from "@/queries"

type CartItem = { product: Product, quantity: number }

const PAGE_SIZE = 50
const CREDIT_DAYS = 30

export default function Checkout({ user, offline }: { user: PublicUser, offline: OfflineState }) {
    const queryClient = useQueryClient()
    const searchRef = useRef<HTMLInputElement>(null)

    const [search, setSearch] = useState("")
    const [cart, setCart] = useState<CartItem[]>([])
    const [paymentLines, setPaymentLines] = useState<PaymentLine[]>(() => [newPaymentLine()])
    const [discountText, setDiscountText] = useState("")
    const [client, setClient] = useState<Client | null>(null)
    const [creditDueDate, setCreditDueDate] = useState(() => localDate(CREDIT_DAYS))
    // Produto por peso recém-adicionado: a quantidade dele recebe o foco
    const [focusedProductId, setFocusedProductId] = useState<string | null>(null)
    // Uma chave por venda, repetida nas novas tentativas: nem a API nem a fila offline registram a mesma venda duas vezes
    const idempotencyKey = useRef<string | null>(null)
    const [message, setMessage] = useState<{ type: "success" | "error", text: string } | null>(null)
    const [lastSale, setLastSale] = useState<Sale | null>(null)
    const [printing, setPrinting] = useState(false)
    const [thermalPrinters, setThermalPrinters] = useState<ThermalPrinter[]>([])
    const [thermalPrinter, setThermalPrinter] = useState(() => localStorage.getItem("vyse-thermal-printer") ?? "")

    // Venda esvaziada é outra venda
    useEffect(() => {
        if (cart.length === 0) idempotencyKey.current = null
    }, [cart.length])

    const [term, setTerm] = useState("")
    useEffect(() => {
        const timer = setTimeout(() => setTerm(search.trim()), 200)
        return () => clearTimeout(timer)
    }, [search])

    useEffect(() => {
        window.vyse.thermal.listPrinters().then(result => {
            if (!result.ok) return console.error("[IMPRESSORAS]", result.reason)
            setThermalPrinters(result.printers)
            // A impressora escolhida antes pode ter sido removida: volta para a padrão do sistema
            setThermalPrinter(prev => result.printers.some(printer => printer.name === prev) ? prev : "")
        }).catch((error: unknown) => console.error("[IMPRESSORAS]", error))
    }, [])

    // Ao voltar a conexão, a venda offline ganha o número definitivo e os totais mudam
    useEffect(() => {
        if (offline.synced.length === 0) return
        setLastSale(prev => offline.synced.find(entry => entry.id === prev?.id)?.sale ?? prev)
        queryClient.invalidateQueries({ queryKey: productsQueryKey })
        queryClient.invalidateQueries({ queryKey: cashQueryKey })
    }, [offline.synced, queryClient])

    const { data: page, isLoading } = useQuery({
        queryKey: [...productsQueryKey, term],
        queryFn: () => getProducts({ q: term, pageSize: PAGE_SIZE }),
        placeholderData: keepPreviousData,
    })
    const filtered = page?.items ?? []

    const company = user.companies.find(c => c.id === user.activeCompanyId)
    const maxDiscountPercent = company?.maxDiscountPercent ?? 0
    const subtotal = toCents(cart.reduce((sum, item) => sum + lineTotal(item.product.finalPrice, item.quantity), 0))
    const discount = discountText.trim() === "" ? 0 : toCents(parseNumber(discountText) ?? NaN)
    const discountError = discountProblem(subtotal, discount, maxDiscountPercent)
    const total = discountError ? subtotal : toCents(subtotal - discount)
    const payment = resolveLines(paymentLines, total)
    const creditAmount = payment.ok ? payment.payments.find(line => line.method === "STORE_CREDIT")?.amount ?? 0 : 0
    const canFinish = cart.length > 0 && payment.ok && !discountError && (creditAmount === 0 || client !== null)

    function changeQuantity(product: Product, quantity: number) {
        if (quantity > product.quantityInStock) {
            setMessage({ type: "error", text: `Estoque insuficiente: há ${formatQuantity(product.quantityInStock, product.unit)} de ${product.name}` })
            return false
        }
        setMessage(null)
        setCart(prev => prev.map(item => item.product.id === product.id ? { ...item, quantity } : item))
        return true
    }

    function addItem(product: Product) {
        const inCart = cart.find(item => item.product.id === product.id)?.quantity ?? 0
        const byWeight = allowsFraction(product.unit)
        setSearch("")
        // Por peso, bipar de novo não soma 1 kg: leva o cursor para a quantidade
        if (byWeight) setFocusedProductId(product.id)
        else searchRef.current?.focus()

        if (inCart > 0) {
            if (!byWeight) changeQuantity(product, inCart + 1)
            return
        }
        const quantity = byWeight ? Math.min(1, product.quantityInStock) : 1
        if (quantity <= 0 || quantity > product.quantityInStock) {
            setFocusedProductId(null)
            setMessage({ type: "error", text: `Estoque insuficiente de ${product.name}` })
            return
        }
        setMessage(null)
        setCart(prev => [...prev, { product, quantity: toQuantity(quantity) }])
    }

    // O leitor de código de barras digita o código e envia Enter, como um teclado; por isso a busca é
    // feita na hora, sem esperar o debounce
    async function handleSearchKey(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key !== "Enter") return
        const code = search.trim()
        if (!code) return
        try {
            const { items } = await queryClient.fetchQuery({
                queryKey: [...productsQueryKey, code],
                queryFn: () => getProducts({ q: code, pageSize: PAGE_SIZE }),
            })
            const product = items.find(p => matchesProductCode(p, code)) ?? (items.length === 1 ? items[0] : undefined)
            if (product) addItem(product)
            else if (items.length === 0) setMessage({ type: "error", text: "Produto não encontrado" })
        } catch (error) {
            setMessage({ type: "error", text: error instanceof Error ? error.message : "Falha ao buscar o produto" })
        }
    }

    const finishSale = useMutation({
        mutationFn: () => createSale({
            // O preço só é usado se a venda ficar offline; com conexão, vale o do servidor
            items: cart.map(item => ({ productId: item.product.id, quantity: item.quantity, unitPrice: item.product.finalPrice })),
            discount,
            payments: toTendered(paymentLines, total),
            customerId: client?.id,
            creditDueDate: creditAmount > 0 ? creditDueDate || undefined : undefined,
            idempotencyKey: idempotencyKey.current ??= crypto.randomUUID(),
        }),
        onSuccess: sale => {
            setCart([])
            setDiscountText("")
            setClient(null)
            setCreditDueDate(localDate(CREDIT_DAYS))
            setPaymentLines([newPaymentLine()])
            setLastSale(sale)
            const change = sale.change > 0 ? ` · troco ${formatCurrency(sale.change)}` : ""
            setMessage({ type: "success", text: sale.number
                ? `Venda #${sale.number} concluída: ${formatCurrency(sale.total)}${change}`
                : `Venda guardada para envio: ${formatCurrency(sale.total)}${change}` })
            queryClient.invalidateQueries({ queryKey: productsQueryKey })
            queryClient.invalidateQueries({ queryKey: cashQueryKey })
            queryClient.invalidateQueries({ queryKey: clientsQueryKey })
            searchRef.current?.focus()
        },
        onError: error => setMessage({ type: "error", text: error.message }),
    })

    // NFC-e da última venda: o resultado entra na venda para o cupom já sair com a chave e o protocolo
    const issueInvoice = useMutation({
        mutationFn: (saleId: string) => emitInvoice(saleId),
        onSuccess: invoice => {
            setLastSale(prev => prev && prev.id === invoice.saleId ? { ...prev, invoice } : prev)
            if (invoice.status === "AUTHORIZED") setMessage({ type: "success", text: `NFC-e nº ${invoice.number ?? ""} autorizada` })
            else if (invoice.status === "PROCESSING") setMessage({ type: "error", text: invoice.message ?? "NFC-e em processamento: consulte em Pedidos no painel web" })
            else setMessage({ type: "error", text: `NFC-e rejeitada: ${invoice.message ?? "sem motivo informado"}` })
        },
        onError: error => setMessage({ type: "error", text: error.message }),
    })
    const invoiceStatus = lastSale?.invoice?.status
    const canIssueInvoice = lastSale !== null && lastSale.number !== undefined && lastSale.status === "COMPLETED" && (!invoiceStatus || invoiceStatus === "REJECTED")

    async function printReceipt() {
        if (!lastSale || printing) return
        setPrinting(true)
        try {
            // Espera o cupom (portal) ir para o DOM antes de abrir a impressão
            await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
            const result = await window.vyse.print()
            if (!result.ok && result.reason !== "cancelled") setMessage({ type: "error", text: `Não foi possível imprimir: ${result.reason}` })
        } finally {
            setPrinting(false)
            searchRef.current?.focus()
        }
    }

    async function printThermal() {
        if (!lastSale || printing) return
        setPrinting(true)
        try {
            await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
            const result = await window.vyse.thermal.print(thermalPrinter || undefined)
            if (!result.ok) setMessage({ type: "error", text: `Não foi possível imprimir na térmica: ${result.reason}` })
            else setMessage({ type: "success", text: "Cupom enviado para a impressora térmica" })
        } finally {
            setPrinting(false)
            searchRef.current?.focus()
        }
    }

    const printRef = useRef(printReceipt)
    printRef.current = printReceipt
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "F8") {
                event.preventDefault()
                printRef.current()
            }
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [])

    const signOut = useMutation({
        mutationFn: logout,
        onSettled: () => {
            queryClient.removeQueries({ queryKey: productsQueryKey })
            queryClient.removeQueries({ queryKey: cashQueryKey })
            queryClient.resetQueries({ queryKey: meQueryKey })
        },
    })

    function handleSignOut() {
        if (!offline.online && !confirm("Sem conexão, não será possível entrar de novo até ela voltar. Sair mesmo assim?")) return
        signOut.mutate()
    }

    return (
        <div className="flex h-full flex-col">
            {lastSale && <Receipt sale={lastSale} company={company} />}
            <header className="flex items-center justify-between border-b-2 border-foreground px-6 py-3">
                <div className="flex flex-col">
                    <span className="text-lg text-text-head">{company?.name ?? "Vysesystem"}</span>
                    <span className="text-xs text-sub-text">Caixa de {user.name} · v{window.vyse.versions.app}</span>
                </div>
                <button onClick={handleSignOut} className="cursor-pointer rounded-[15px] border-2 border-foreground px-4 py-2 text-sm transition-all duration-150 hover:bg-foreground">
                    Sair
                </button>
            </header>
            <div className="px-6 pt-4">
                <CashRegisterBar online={offline.online} pendingSales={offline.sales.length} onDialogClose={() => searchRef.current?.focus()} />
                <PendingSales sales={offline.sales} />
            </div>
            <main className="grid min-h-0 flex-1 grid-cols-[1fr_400px] gap-6 p-6">
                <section className="flex min-h-0 flex-col gap-4">
                    <input
                        ref={searchRef}
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        onKeyDown={handleSearchKey}
                        autoFocus
                        aria-label="Produto"
                        placeholder="Código, código de barras ou nome (Enter adiciona)"
                        className={fieldClass}
                    />
                    <div className="min-h-0 flex-1 overflow-y-auto rounded-[15px] border-2 border-foreground">
                        {isLoading ? (
                            <p className="p-4 text-sub-text">Carregando produtos...</p>
                        ) : filtered.length === 0 ? (
                            <p className="p-4 text-sub-text">Nenhum produto encontrado.</p>
                        ) : (
                            <ul>
                                {filtered.map(product => (
                                    <li key={product.id}>
                                        <button
                                            onClick={() => addItem(product)}
                                            className="flex w-full items-center justify-between border-b-2 border-foreground px-4 py-3 text-left hover:bg-second-background"
                                        >
                                            <span>
                                                <span className="mr-3 text-sub-text">#{product.code}</span>
                                                {product.name}
                                            </span>
                                            <span className="flex gap-6">
                                                <span className="text-sm text-sub-text">{formatQuantity(product.quantityInStock, product.unit)}</span>
                                                <span>{formatCurrency(product.finalPrice)}{allowsFraction(product.unit) && <span className="text-sm text-sub-text">/{product.unit.toLowerCase()}</span>}</span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </section>
                <aside className="flex min-h-0 flex-col gap-4 rounded-[15px] border-2 border-foreground bg-second-background p-5">
                    <h2 className="text-xl">Venda atual</h2>
                    <ul className="min-h-0 flex-1 overflow-y-auto">
                        {cart.map(item => (
                            <li key={item.product.id} className="flex items-center justify-between gap-2 border-b-2 border-foreground py-2">
                                <span className="flex min-w-0 items-center gap-2">
                                    <QuantityInput
                                        product={item.product}
                                        quantity={item.quantity}
                                        autoFocus={focusedProductId === item.product.id}
                                        onChange={quantity => changeQuantity(item.product, quantity)}
                                        onDone={() => {
                                            setFocusedProductId(null)
                                            searchRef.current?.focus()
                                        }}
                                    />
                                    <span className="text-sm text-sub-text">{item.product.unit.toLowerCase()}</span>
                                    <span className="truncate">{item.product.name}</span>
                                </span>
                                <span className="flex items-center gap-3">
                                    {formatCurrency(lineTotal(item.product.finalPrice, item.quantity))}
                                    <button
                                        onClick={() => setCart(prev => prev.filter(i => i.product.id !== item.product.id))}
                                        aria-label={`Remover ${item.product.name}`}
                                        className="text-sub-text hover:text-red-400"
                                    >
                                        ✕
                                    </button>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <label className="flex flex-col gap-1">
                        <span className="text-sm text-sub-text">Desconto (R$){subtotal > 0 && ` · até ${formatCurrency(maxDiscount(subtotal, maxDiscountPercent))}`}</span>
                        <input value={discountText} onChange={e => setDiscountText(e.target.value)} inputMode="decimal" placeholder="0,00" className={fieldClass} />
                        {discountError && <span role="alert" className="text-[13px] text-red-400">{discountError}</span>}
                    </label>
                    <PaymentLines lines={paymentLines} total={total} onChange={setPaymentLines} fieldClass={fieldClass} />
                    {creditAmount > 0 && (
                        <CreditFields client={client} amount={creditAmount} dueDate={creditDueDate} fieldClass={fieldClass} onChangeClient={setClient} onChangeDueDate={setCreditDueDate} />
                    )}
                    <div className="flex items-center justify-between text-2xl">
                        <span>Total</span>
                        <span className="text-text-head">{formatCurrency(total)}</span>
                    </div>
                    {message && (
                        <span role="status" className={message.type === "error" ? "text-sm text-red-400" : "text-sm text-green-400"}>
                            {message.text}
                        </span>
                    )}
                    {canIssueInvoice && (
                        <button
                            type="button"
                            onClick={() => issueInvoice.mutate(lastSale.id)}
                            disabled={issueInvoice.isPending}
                            className="rounded-[15px] border-2 border-foreground py-2 text-sm enabled:cursor-pointer enabled:hover:border-middleground disabled:text-sub-text"
                        >
                            {issueInvoice.isPending ? "Emitindo NFC-e..." : invoiceStatus === "REJECTED" ? "Emitir NFC-e novamente" : `Emitir NFC-e da venda #${lastSale.number ?? ""}`}
                        </button>
                    )}
                    {lastSale && (
                        <div className="flex gap-2">
                            {thermalPrinters.length > 0 && (
                                <select
                                    aria-label="Impressora térmica"
                                    value={thermalPrinter}
                                    onChange={event => {
                                        setThermalPrinter(event.target.value)
                                        localStorage.setItem("vyse-thermal-printer", event.target.value)
                                    }}
                                    className="min-w-0 flex-1 rounded-[15px] border-2 border-foreground bg-second-background px-3 py-2 text-sm outline-none"
                                >
                                    <option value="">Impressora padrão do sistema</option>
                                    {thermalPrinters.map(printer => (
                                        <option key={printer.name} value={printer.name}>{printer.label}</option>
                                    ))}
                                </select>
                            )}
                            <button
                                type="button"
                                onClick={printThermal}
                                disabled={printing}
                                className="rounded-[15px] border-2 border-foreground px-3 py-2 text-sm enabled:hover:border-middleground disabled:text-sub-text"
                            >
                                Térmica
                            </button>
                            <button
                                type="button"
                                onClick={printReceipt}
                                disabled={printing}
                                className="rounded-[15px] bg-foreground px-3 py-2 text-sm enabled:hover:bg-middleground disabled:text-sub-text"
                            >
                                {printing ? "Imprimindo..." : "Visualizar"} <kbd className="text-xs text-sub-text">F8</kbd>
                            </button>
                        </div>
                    )}
                    <button
                        onClick={() => finishSale.mutate()}
                        disabled={!canFinish || finishSale.isPending}
                        className="rounded-[15px] bg-text-head py-3 font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                        {finishSale.isPending ? "Finalizando..." : "Finalizar venda"}
                    </button>
                </aside>
            </main>
        </div>
    )
}