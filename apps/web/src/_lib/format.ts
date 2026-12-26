const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
export { toCents } from "@vysesystem/schemas"

export function formatCurrency(value: number) {
    return currencyFormatter.format(value)
}

// Datas sem horário (ex.: admissão) ficam à meia-noite UTC; formatar em UTC evita mostrar o dia anterior no Brasil
const dateFormatter = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" })

export function formatDate(date: Date) {
    return dateFormatter.format(date)
}

// Valor para <input type="date">: "2025-01-31"
export function toDateInputValue(date: Date) {
    return date.toISOString().slice(0, 10)
}

// "2026-12-31" -> "31/12/2026"
export function formatDateOnly(date: string) {
    return dateFormatter.format(new Date(`${date}T00:00:00Z`))
}

// Data de hoje (ou daqui a alguns dias) no fuso do navegador: "2026-12-25"
export function localDate(daysFromNow = 0) {
    const date = new Date()
    date.setDate(date.getDate() + daysFromNow)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function formatCnpj(cnpj: string) {
    const digits = cnpj.replace(/\D/g, "")
    if (digits.length !== 14) return cnpj
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
}

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })

// Data e hora no fuso do navegador (registro de quando algo aconteceu)
export function formatDateTime(date: Date | string) {
    return dateTimeFormatter.format(typeof date === "string" ? new Date(date) : date)
}