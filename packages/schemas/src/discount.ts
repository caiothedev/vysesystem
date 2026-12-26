import { toCents } from "./money"

// Teto do limite de desconto que uma empresa pode configurar, em % do subtotal
export const MAX_DISCOUNT_PERCENT = 50

// Maior desconto, em reais, que uma venda com este subtotal pode ter
export function maxDiscount(subtotal: number, maxDiscountPercent: number) {
    const percent = Math.min(Math.max(maxDiscountPercent, 0), MAX_DISCOUNT_PERCENT)
    return toCents((subtotal * percent) / 100)
}

// Motivo de o desconto não valer, ou null. Usado no caixa (web e desktop) e na API
export function discountProblem(subtotal: number, discount: number, maxDiscountPercent: number): string | null {
    if (Number.isNaN(discount) || discount < 0) return "Desconto inválido"
    if (discount === 0) return null
    const limit = maxDiscount(subtotal, maxDiscountPercent)
    if (discount <= limit) return null
    return `Desconto acima do limite da empresa (${maxDiscountPercent.toLocaleString("pt-BR")}%: até ${limit.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`
}
