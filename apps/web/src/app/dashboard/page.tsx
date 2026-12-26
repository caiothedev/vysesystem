"use client"

import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import { Client, Employee, Product, Sale, SaleStatus } from "@vysesystem/types"
import { paymentMethodLabel } from "@/_lib/constants"
import { formatCurrency, localDate } from "@/_lib/format"
import { countUnits, discountProblem, formatQuantity, isValidQuantity, lineTotal, maxDiscount, toQuantity } from "@/_lib/schemas"
import { useActiveCompany } from "@/_contexts/AuthContext"
import { toNumber } from "@/_hooks/use-entity-form"
import { useEmployees } from "@/_hooks/use-employees"
import { useCreateSale } from "@/_hooks/use-sales"
import { fieldClass } from "@/_components/Modals/FormField"
import ProductEntry from "@/_components/PosUi/ProductEntry"
import CartTable, { type CartItem } from "@/_components/PosUi/CartTable"
import ModalSaleSuccess from "@/_components/PosUi/ModalSaleSuccess"
import ClientPicker from "@/_components/PosUi/ClientPicker"
import PaymentEditor, { initialPaymentState, pendingMethod, resolvePaymentState, toTendered, type PaymentState } from "@/_components/PosUi/PaymentEditor"
import CreditInfo from "@/_components/PosUi/CreditInfo"
import CashRegisterBar from "@/_components/CashUi/CashRegisterBar"

const NO_EMPLOYEES: Employee[] = []
// Operadores de caixa cabem numa lista só; produtos e clientes são buscados no servidor
const MAX_CASHIERS = 100
const CREDIT_DAYS = 30

const toCents = (value: number) => Math.round(value * 100) / 100

export default function Dashboard() {
	const { data: employeesPage } = useEmployees({ pageSize: MAX_CASHIERS })
	const employees = employeesPage?.items ?? NO_EMPLOYEES
	const createSale = useCreateSale()

	const searchRef = useRef<HTMLInputElement>(null)

	const [cart, setCart] = useState<CartItem[]>([])
	const [customer, setCustomer] = useState<Client | null>(null)
	const [cashierId, setCashierId] = useState("")
	const [payment, setPayment] = useState<PaymentState>(initialPaymentState)
	const [discountText, setDiscountText] = useState("")
	const [creditDueDate, setCreditDueDate] = useState(() => localDate(CREDIT_DAYS))
	// Uma chave por pedido: se a resposta se perder e o operador tentar de novo, a API devolve a mesma venda
	const idempotencyKey = useRef<string | null>(null)
	const maxDiscountPercent = useActiveCompany()?.maxDiscountPercent ?? 0
	const [completed, setCompleted] = useState<Sale | null>(null)

	const subtotal = toCents(cart.reduce((sum, item) => sum + lineTotal(item.product.finalPrice, item.quantity), 0))
	const discount = toCents(toNumber(discountText) ?? 0)
	const total = toCents(subtotal - discount)
	const resolved = resolvePaymentState(payment, total)
	const change = resolved.ok ? resolved.change : 0
	const itemsCount = countUnits(cart.map(item => ({ quantity: item.quantity, unit: item.product.unit })))

	const discountError = discountProblem(subtotal, discount, maxDiscountPercent)
	const creditAmount = resolved.ok ? resolved.payments.find(line => line.method === "STORE_CREDIT")?.amount ?? 0 : 0

	// Estoque é conferido só para vendas concluídas na API; aqui avisamos antes de lançar
	// (com o estoque de quando o produto foi buscado; a API confere o valor atual)
	function hasStock(product: Product, quantity: number) {
		if (quantity <= product.quantityInStock) return true

		toast.error(product.quantityInStock === 0
			? `${product.name} está sem estoque`
			: `Estoque insuficiente: ${formatQuantity(product.quantityInStock, product.unit)} de ${product.name} disponíveis`)
		return false
	}

	function addItem(product: Product, quantity: number) {
		const inCart = cart.find(item => item.product.id === product.id)?.quantity ?? 0
		if (!hasStock(product, toQuantity(inCart + quantity))) return false

		setCart(prev => inCart > 0
			? prev.map(item => item.product.id === product.id ? { ...item, quantity: toQuantity(item.quantity + quantity) } : item)
			: [...prev, { product, quantity }])
		return true
	}

	function changeQuantity(productId: string, quantity: number) {
		const item = cart.find(i => i.product.id === productId)
		if (!item || !isValidQuantity(quantity, item.product.unit) || !hasStock(item.product, quantity)) return
		setCart(prev => prev.map(i => i.product.id === productId ? { ...i, quantity } : i))
	}

	function removeItem(productId: string) {
		setCart(prev => prev.filter(item => item.product.id !== productId))
	}

	function clearSale() {
		setCart([])
		setCustomer(null)
		setPayment(initialPaymentState)
		setDiscountText("")
		setCreditDueDate(localDate(CREDIT_DAYS))
		idempotencyKey.current = null
	}

	const canSave = cart.length > 0 && !discountError && !createSale.isPending
	// Concluir exige o pagamento fechando o total; pendente ainda não foi pago
	const canSubmit = canSave && resolved.ok && (creditAmount === 0 || customer !== null)

	async function submit(status: Exclude<SaleStatus, "CANCELLED">) {
		if (status === "COMPLETED" ? !canSubmit : !canSave) return

		idempotencyKey.current ??= crypto.randomUUID()
		try {
			const sale = await createSale.mutateAsync({
				items: cart.map(item => ({ productId: item.product.id, quantity: item.quantity })),
				discount,
				...(status === "COMPLETED" ? { payments: toTendered(payment, total) } : { paymentMethod: pendingMethod(payment) }),
				status,
				cashierId: cashierId || undefined,
				customerId: customer?.id,
				creditDueDate: creditDueDate || undefined,
				idempotencyKey: idempotencyKey.current,
			})
			setCompleted(sale)
			// O operador continua o mesmo na próxima venda
			clearSale()
		} catch {
			// O erro já foi exibido ao usuário; o pedido continua montado para nova tentativa
		}
	}

	// Atalhos de teclado: F2 busca produto, F9 finaliza a venda
	const submitRef = useRef(submit)
	submitRef.current = submit
	useEffect(() => {
		function handleKeyDown(e: KeyboardEvent) {
			if (e.key === "F2") {
				e.preventDefault()
				searchRef.current?.focus()
			} else if (e.key === "F9") {
				e.preventDefault()
				submitRef.current("COMPLETED")
			}
		}
		window.addEventListener("keydown", handleKeyDown)
		return () => window.removeEventListener("keydown", handleKeyDown)
	}, [])

	return (
		<>
			<div className="w-full h-full p-[18px] flex flex-col gap-[18px] overflow-y-auto">
				<CashRegisterBar />
				<div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)] gap-[18px]">
					{/* Lançamento de itens */}
					<div className="flex flex-col gap-[15px] min-w-0">
						<ProductEntry
							searchRef={searchRef}
							onAdd={addItem}
						/>
						<div className="flex flex-col gap-2 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
							<div className="flex flex-row items-center justify-between">
								<h2 className="text-xl font-semibold">Pedido de Venda</h2>
								{cart.length > 0 && (
									<button type="button" onClick={clearSale} className="text-[14px] text-[var(--sub-text)] hover:text-red-400 transition-fast cursor-pointer">
										Limpar pedido
									</button>
								)}
							</div>
							<CartTable items={cart} onChangeQuantity={changeQuantity} onRemove={removeItem} />
						</div>
					</div>
					{/* Fechamento */}
					<div className="flex flex-col gap-[15px] p-4 border-2 border-[var(--foreground)] rounded-[15px] h-fit">
						<div className="flex flex-col gap-1">
							<span className="text-[14px] text-[var(--sub-text)]">Cliente</span>
							<ClientPicker value={customer} onChange={setCustomer} />
						</div>
						<label className="flex flex-col gap-1">
							<span className="text-[14px] text-[var(--sub-text)]">Operador de caixa</span>
							<select value={cashierId} onChange={(e) => setCashierId(e.target.value)} className={fieldClass}>
								<option value="" className="bg-[var(--background)]">Não informado</option>
								{employees.map(employee => (
									<option key={employee.id} value={employee.id} className="bg-[var(--background)]">{employee.name}</option>
								))}
							</select>
						</label>
						<label className="flex flex-col gap-1">
							<span className="text-[14px] text-[var(--sub-text)]">Desconto (R$){subtotal > 0 && ` · até ${formatCurrency(maxDiscount(subtotal, maxDiscountPercent))}`}</span>
							<input
								type="number"
								min={0}
								step="0.01"
								inputMode="decimal"
								placeholder="0,00"
								value={discountText}
								onChange={(e) => setDiscountText(e.target.value)}
								className={fieldClass}
							/>
							{discountError && <span role="alert" className="text-[13px] text-red-400">{discountError}</span>}
						</label>
						<PaymentEditor total={discountError ? subtotal : total} value={payment} onChange={setPayment} />
						{creditAmount > 0 && (
							<CreditInfo customer={customer} amount={creditAmount} dueDate={creditDueDate} minDate={localDate()} onChangeDueDate={setCreditDueDate} />
						)}
						<div className="flex flex-col gap-2 bg-[var(--foreground)] p-4 rounded-[15px]">
							<div className="flex flex-row justify-between">
								<span className="text-[var(--sub-text)]">Subtotal ({itemsCount} {itemsCount === 1 ? "item" : "itens"})</span>
								<span>{formatCurrency(subtotal)}</span>
							</div>
							<div className="flex flex-row justify-between">
								<span className="text-[var(--sub-text)]">Desconto</span>
								<span>- {formatCurrency(discountError ? 0 : discount)}</span>
							</div>
							<div className="flex flex-row justify-between text-2xl font-semibold pt-1">
								<span>Total</span>
								<span className="text-[var(--text-head)]">{formatCurrency(discountError ? subtotal : total)}</span>
							</div>
							{payment.split && resolved.ok && resolved.payments.map(line => (
								<div key={line.method} className="flex flex-row justify-between text-[14px]">
									<span className="text-[var(--sub-text)]">{paymentMethodLabel(line.method)}</span>
									<span>{formatCurrency(line.amount)}</span>
								</div>
							))}
							{change > 0 && (
								<div className="flex flex-row justify-between text-lg">
									<span className="text-[var(--sub-text)]">Troco</span>
									<span>{formatCurrency(change)}</span>
								</div>
							)}
						</div>
						<div className="flex flex-col gap-2">
							<button
								type="button"
								disabled={!canSubmit}
								onClick={() => submit("COMPLETED")}
								className="w-full py-3 bg-[var(--text-head)] text-[var(--background)] font-semibold rounded-[15px] transition-normal enabled:hover:brightness-90 enabled:cursor-pointer disabled:opacity-40"
							>
								{createSale.isPending ? "Registrando" : "Finalizar venda"} <kbd className="text-[12px] font-normal">F9</kbd>
							</button>
							<button
								type="button"
								disabled={!canSave}
								onClick={() => submit("PENDING")}
								className="w-full py-2 bg-[var(--foreground)] hover:bg-[var(--middleground)] rounded-[15px] transition-normal disabled:text-[var(--sub-text)] enabled:cursor-pointer"
							>
								Salvar como pendente
							</button>
						</div>
					</div>
				</div>
			</div>
			<ModalSaleSuccess
				sale={completed}
				onClose={() => {
					setCompleted(null)
					searchRef.current?.focus()
				}}
			/>
		</>
	)
}