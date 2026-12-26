import { toCents, type PaymentMethodValue } from "./money"
import { isValidQuantity, lineTotal, toQuantity } from "./quantity"

// Regras de pagamento e devolução, puras para servidor, web e desktop mostrarem os mesmos números

export type TenderedPayment = { method: PaymentMethodValue, amount: number }

export type ResolvedPayments =
    | { ok: true, payments: TenderedPayment[], change: number, tendered: number, primaryMethod: PaymentMethodValue }
    | { ok: false, error: string, missing: number }

// Recebe o que o cliente entregou em cada forma e devolve o valor aplicado de cada uma, o troco e a forma principal.
// Só dinheiro gera troco: cartão, PIX e carteira não podem passar do que falta pagar
export function resolvePayments(total: number, tendered: TenderedPayment[]): ResolvedPayments {
    // Junta formas repetidas, mantendo a ordem em que apareceram
    const byMethod = new Map<PaymentMethodValue, number>()
    for (const payment of tendered) {
        if (!(payment.amount > 0)) continue
        byMethod.set(payment.method, toCents((byMethod.get(payment.method) ?? 0) + payment.amount))
    }

    const sum = toCents([...byMethod.values()].reduce((acc, amount) => acc + amount, 0))
    if (sum < total) return { ok: false, error: "O valor pago não cobre o total da venda", missing: toCents(total - sum) }

    const money = byMethod.get("MONEY") ?? 0
    const others = toCents(sum - money)
    if (others > total) return { ok: false, error: "Só pagamento em dinheiro pode passar do total (troco)", missing: 0 }

    const change = toCents(sum - total)
    if (change > 0) byMethod.set("MONEY", toCents(money - change))

    const payments = [...byMethod.entries()]
        .filter(([, amount]) => amount > 0)
        .map(([method, amount]) => ({ method, amount }))
    if (payments.length === 0) payments.push({ method: tendered[0]?.method ?? "MONEY", amount: 0 })

    // Forma principal: a de maior valor aplicado (empate fica com a que veio primeiro)
    const primaryMethod = payments.reduce((best, payment) => payment.amount > best.amount ? payment : best).method

    return { ok: true, payments, change, tendered: sum, primaryMethod }
}

export type ReturnableItem = { id: string, quantity: number, returnedQuantity: number, unitPrice: number, unit?: string }
export type ReturnRequestItem = { saleItemId: string, quantity: number }

export type RefundPlan =
    | { ok: true, amount: number, items: { saleItemId: string, quantity: number, total: number }[] }
    | { ok: false, error: string }

// Quanto devolver ao cliente. O desconto da venda é rateado proporcionalmente; quando a devolução zera
// o que restava da venda, o valor é exatamente o que falta reembolsar (sem sobra de arredondamento)
export function planRefund(
    sale: { subtotal: number, total: number, refundedTotal: number },
    items: ReturnableItem[],
    request: ReturnRequestItem[],
): RefundPlan {
    const itemById = new Map(items.map(item => [item.id, item]))
    const quantities = new Map<string, number>()
    for (const entry of request) {
        quantities.set(entry.saleItemId, toQuantity((quantities.get(entry.saleItemId) ?? 0) + entry.quantity))
    }

    const planned: { saleItemId: string, quantity: number, total: number }[] = []
    for (const [saleItemId, quantity] of quantities) {
        const item = itemById.get(saleItemId)
        if (!item) return { ok: false, error: "Item não pertence a esta venda" }
        if (!isValidQuantity(quantity, item.unit)) return { ok: false, error: "Quantidade inválida" }
        if (quantity > toQuantity(item.quantity - item.returnedQuantity)) {
            return { ok: false, error: "Quantidade maior que a disponível para devolução" }
        }
        planned.push({ saleItemId, quantity, total: lineTotal(item.unitPrice, quantity) })
    }

    const remaining = toCents(sale.total - sale.refundedTotal)
    const returnsEverything = items.every(item => toQuantity(item.returnedQuantity + (quantities.get(item.id) ?? 0)) === item.quantity)

    const gross = planned.reduce((acc, item) => acc + item.total, 0)
    const ratio = sale.subtotal > 0 ? sale.total / sale.subtotal : 0
    const amount = returnsEverything ? remaining : Math.min(remaining, toCents(gross * ratio))

    return { ok: true, amount, items: planned }
}