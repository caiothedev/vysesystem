import { useEffect, useRef, useState } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Product, PublicUser, Sale } from "@vysesystem/types"
import { createSale, emitInvoice, getProducts, logout } from "@vysesystem/api-client"
import { toCents } from "@vysesystem/schemas"
import { formatCurrency } from "@/format"
import Receipt from "@/components/Receipt"
import PaymentLines, { newPaymentLine, resolveLines, toTendered, type PaymentLine } from "@/components/PaymentLines"
import CashRegisterBar, { fieldClass } from "@/components/CashRegister"
import { cashQueryKey, meQueryKey, productsQueryKey } from "@/queries"

type CartItem = { product: Product, quantity: number }

const PAGE_SIZE = 50

export default function Checkout({ user }: { user: PublicUser }) {
    const queryClient = useQueryClient()
    const searchRef = useRef<HTMLInputElement>(null)

    const [search, setSearch] = useState("")
    const [cart, setCart] = useState<CartItem[]>([])
    const [paymentLines, setPaymentLines] = useState<PaymentLine[]>(() => [newPaymentLine()])
    const [message, setMessage] = useState<{ type: "success" | "error", text: string } | null>(null)
    const [lastSale, setLastSale] = useState<Sale | null>(null)
    const [printing, setPrinting] = useState(false)
    const [thermalPrinters, setThermalPrinters] = useState<{ name: string, isDefault: boolean }[]>([])
    const [thermalPrinter, setThermalPrinter] = useState(() => localStorage.getItem("vyse-thermal-printer") ?? "")

    const [term, setTerm] = useState("")
    useEffect(() => {
        const timer = setTimeout(() => setTerm(search.trim()), 200)
        return () => clearTimeout(timer)
    }, [search])

    useEffect(() => {
        void window.vyse.thermal.listPrinters().then(result => {
            if (!result.ok) return
            setThermalPrinters(result.printers)
            if (!thermalPrinter) {
                const defaultPrinter = result.printers.find(printer => printer.isDefault)
                if (defaultPrinter) setThermalPrinter(defaultPrinter.name)
            }
        })
    }, [])

    const { data: page, isLoading } = useQuery({
        queryKey: [...productsQueryKey, term],
        queryFn: () => getProducts({ q: term, pageSize: PAGE_SIZE }),
        placeholderData: keepPreviousData,
    })
    const filtered = page?.items ?? []

    const company = user.companies.find(c => c.id === user.activeCompanyId)
    const total = toCents(cart.reduce((sum, item) => sum + item.product.finalPrice * item.quantity, 0))
    const payment = resolveLines(paymentLines, total)

    function addItem(product: Product) {
        const inCart = cart.find(item => item.product.id === product.id)?.quantity ?? 0
        if (inCart + 1 > product.quantityInStock) {
            setMessage({ type: "error", text: `Estoque insuficiente de ${product.name}` })
            return
        }
        setMessage(null)
        setCart(prev => inCart > 0
            ? prev.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
            : [...prev, { product, quantity: 1 }])
        setSearch("")
        searchRef.current?.focus()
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
            const product = items.find(p => String(p.code) === code) ?? (items.length === 1 ? items[0] : undefined)
            if (product) addItem(product)
            else if (items.length === 0) setMessage({ type: "error", text: "Produto não encontrado" })
        } catch (error) {
            setMessage({ type: "error", text: error instanceof Error ? error.message : "Falha ao buscar o produto" })
        }
    }

    const finishSale = useMutation({
        mutationFn: () => createSale({
            items: cart.map(item => ({ productId: item.product.id, quantity: item.quantity })),
            payments: toTendered(paymentLines, total),
        }),
        onSuccess: sale => {
            setCart([])
            setPaymentLines([newPaymentLine()])
            setLastSale(sale)
            const change = sale.change > 0 ? ` · troco ${formatCurrency(sale.change)}` : ""
            setMessage({ type: "success", text: `Venda ${sale.number ? `#${sale.number} ` : ""}concluída: ${formatCurrency(sale.total)}${change}` })
            queryClient.invalidateQueries({ queryKey: productsQueryKey })
            queryClient.invalidateQueries({ queryKey: cashQueryKey })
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
    const canIssueInvoice = lastSale !== null && lastSale.status === "COMPLETED" && (!invoiceStatus || invoiceStatus === "REJECTED")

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

    return (
        <div className="flex h-full flex-col">
            {lastSale && <Receipt sale={lastSale} company={company} />}
            <header className="flex items-center justify-between border-b-2 border-foreground px-6 py-3">
                <div className="flex flex-col">
                    <span className="text-lg text-text-head">{company?.name ?? "Vysesystem"}</span>
                    <span className="text-xs text-sub-text">Caixa de {user.name} · v{window.vyse.versions.app}</span>
                </div>
                <button onClick={() => signOut.mutate()} className="cursor-pointer rounded-[15px] border-2 border-foreground px-4 py-2 text-sm transition-all duration-150 hover:bg-foreground">
                    Sair
                </button>
            </header>
            <div className="px-6 pt-4">
                <CashRegisterBar onDialogClose={() => searchRef.current?.focus()} />
            </div>
            <main className="grid min-h-0 flex-1 grid-cols-[1fr_400px] gap-6 p-6">
                <section className="flex min-h-0 flex-col gap-4">
                    <input
                        ref={searchRef}
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        onKeyDown={handleSearchKey}
                        autoFocus
                        placeholder="Código ou nome do produto (Enter adiciona)"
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
                                                <span className="text-sm text-sub-text">{product.quantityInStock} un</span>
                                                <span>{formatCurrency(product.finalPrice)}</span>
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
                            <li key={item.product.id} className="flex items-center justify-between border-b-2 border-foreground py-2">
                                <span>{item.quantity}x {item.product.name}</span>
                                <span className="flex items-center gap-3">
                                    {formatCurrency(item.product.finalPrice * item.quantity)}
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
                    <PaymentLines lines={paymentLines} total={total} onChange={setPaymentLines} fieldClass={fieldClass} />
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
                                    {thermalPrinters.map(printer => (
                                        <option key={printer.name} value={printer.name}>{printer.name}{printer.isDefault ? " (padrão)" : ""}</option>
                                    ))}
                                </select>
                            )}
                            <button
                                type="button"
                                onClick={printThermal}
                                disabled={printing || thermalPrinters.length === 0}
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
                        disabled={cart.length === 0 || !payment.ok || finishSale.isPending}
                        className="rounded-[15px] bg-text-head py-3 font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                        {finishSale.isPending ? "Finalizando..." : "Finalizar venda"}
                    </button>
                </aside>
            </main>
        </div>
    )
}