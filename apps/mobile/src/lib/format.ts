import type { PaymentMethod, SaleStatus } from "@vysesystem/types"

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })
const monthYear = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" })
const shortMonth = new Intl.DateTimeFormat("pt-BR", { month: "short" })

export function formatCurrency(value: number) {
    return currency.format(value)
}

export function formatDateTime(value: Date | string) {
    return dateTime.format(typeof value === "string" ? new Date(value) : value)
}

// "2026-12" -> "dezembro de 2026"
export function formatMonth(month: string) {
    const [year, index] = month.split("-").map(Number)
    const label = monthYear.format(new Date(year, index - 1, 1))
    return label.charAt(0).toUpperCase() + label.slice(1)
}

// "2026-12" -> "dez"
export function formatShortMonth(month: string) {
    const [year, index] = month.split("-").map(Number)
    return shortMonth.format(new Date(year, index - 1, 1)).replace(".", "")
}

export function currentMonth(now = new Date()) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function shiftMonth(month: string, delta: number) {
    const [year, index] = month.split("-").map(Number)
    const total = year * 12 + (index - 1) + delta
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`
}

export function deviceTimeZone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo"
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
    MONEY: "Dinheiro",
    PIX: "PIX",
    CREDIT_CARD: "Cartão de Crédito",
    DEBIT_CARD: "Cartão de Débito",
    DIGITAL_WALLETS: "Carteira Digital",
    STORE_CREDIT: "Fiado",
}

export const saleStatusLabels: Record<SaleStatus, string> = {
    PENDING: "Pendente",
    COMPLETED: "Concluído",
    CANCELLED: "Cancelado",
}

export const roleLabels = {
    OWNER: "Proprietário",
    MANAGER: "Gerente",
    CASHIER: "Caixa",
} as const

// Início dos períodos no fuso do aparelho (mesma regra do web: semana começa no domingo)
export function periodStarts(now = new Date()) {
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    const week = new Date(today)
    week.setDate(week.getDate() - week.getDay())
    const month = new Date(today)
    month.setDate(1)
    return { today, week, month }
}