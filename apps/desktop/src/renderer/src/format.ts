import type { PaymentMethod } from "@vysesystem/types"

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })

export function formatCurrency(value: number) {
    return currencyFormatter.format(value)
}

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })

export function formatDateTime(date: Date | string) {
    return dateTimeFormatter.format(typeof date === "string" ? new Date(date) : date)
}

export const paymentMethods: { label: string, value: PaymentMethod }[] = [
    { label: "Dinheiro", value: "MONEY" },
    { label: "PIX", value: "PIX" },
    { label: "Cartão de Crédito", value: "CREDIT_CARD" },
    { label: "Cartão de Débito", value: "DEBIT_CARD" },
    { label: "Carteira Digital", value: "DIGITAL_WALLETS" },
]

export function paymentMethodLabel(method: PaymentMethod) {
    return paymentMethods.find(item => item.value === method)?.label ?? method
}