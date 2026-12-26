import type { PaymentMethod } from "@vysesystem/types"

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })

export function formatCurrency(value: number) {
    return currencyFormatter.format(value)
}

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })

export function formatDateTime(date: Date | string) {
    return dateTimeFormatter.format(typeof date === "string" ? new Date(date) : date)
}

// "2026-12-31" -> "31/12/2026"
export function formatDateOnly(date: string) {
    return date.split("-").reverse().join("/")
}

// Data de hoje (ou daqui a alguns dias) no fuso do computador: "2026-12-25"
export function localDate(daysFromNow = 0) {
    const date = new Date()
    date.setDate(date.getDate() + daysFromNow)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// Texto de um campo numérico; vazio ou inválido vira undefined. Com vírgula, segue o formato brasileiro ("1.234,56")
export function parseNumber(text: string): number | undefined {
    const trimmed = text.trim()
    if (trimmed === "") return undefined
    const value = Number(trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed)
    return Number.isNaN(value) ? undefined : value
}

export const paymentMethods: { label: string, value: PaymentMethod }[] = [
    { label: "Dinheiro", value: "MONEY" },
    { label: "PIX", value: "PIX" },
    { label: "Cartão de Crédito", value: "CREDIT_CARD" },
    { label: "Cartão de Débito", value: "DEBIT_CARD" },
    { label: "Carteira Digital", value: "DIGITAL_WALLETS" },
    { label: "Fiado", value: "STORE_CREDIT" },
]

export function paymentMethodLabel(method: PaymentMethod) {
    return paymentMethods.find(item => item.value === method)?.label ?? method
}