import { HttpError } from "@/_lib/errors"

// Datas sem horário ("2026-12-31") ficam no banco como DATE e no Prisma como meia-noite UTC

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function parseDateOnly(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`)
    if (!DATE_ONLY.test(value) || Number.isNaN(date.getTime()) || toDateOnly(date) !== value) throw new HttpError("Data inválida", 400)
    return date
}

export function toDateOnly(date: Date): string {
    return date.toISOString().slice(0, 10)
}

export function addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

// Mesmo dia n meses depois; 31/01 + 1 mês cai no último dia de fevereiro
export function addMonths(date: Date, months: number): Date {
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
    target.setUTCDate(Math.min(date.getUTCDate(), lastDay))
    return target
}

// Hoje no fuso de quem pediu (?today=2026-12-25). Sem o parâmetro, usa a data em UTC
export function parseToday(params: URLSearchParams): Date {
    const value = params.get("today")
    return parseDateOnly(value || toDateOnly(new Date()))
}
