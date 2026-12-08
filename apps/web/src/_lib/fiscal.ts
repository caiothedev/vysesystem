import "server-only"
import { z } from "zod"
import type { FiscalMethodTotal, FiscalMonth, FiscalReport, PaymentMethod } from "@vysesystem/types"
import { getDb } from "@/_lib/db"
import { HttpError } from "@/_lib/errors"
import { toCents } from "@/_lib/format"

const MONTHS_IN_HISTORY = 12

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido (use AAAA-MM)")

// Fuso IANA do navegador (ex.: "America/Sao_Paulo"): o mês começa à meia-noite local, não em UTC
const timeZoneSchema = z.string().min(1).max(64).refine(timeZone => {
    try {
        new Intl.DateTimeFormat("pt-BR", { timeZone })
        return true
    } catch {
        return false
    }
}, "Fuso horário inválido")

export type FiscalPeriod = { month: string, timeZone: string }

export function parseFiscalParams(params: URLSearchParams): FiscalPeriod {
    const month = monthSchema.safeParse(params.get("month"))
    if (!month.success) throw new HttpError("Parâmetro month ausente ou inválido (use AAAA-MM)", 400)
    const timeZone = timeZoneSchema.safeParse(params.get("timeZone"))
    if (!timeZone.success) throw new HttpError("Parâmetro timeZone ausente ou inválido", 400)
    return { month: month.data, timeZone: timeZone.data }
}

// "2026-12" deslocado em meses: shiftMonth("2026-12", -11) === "2026-01"
export function shiftMonth(month: string, delta: number): string {
    const [year, monthIndex] = month.split("-").map(Number)
    const total = year * 12 + (monthIndex - 1) + delta
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`
}

// Início de um mês no fuso dado, convertido para UTC (como o Prisma grava as datas). O Postgres faz a conversão,
// então horário de verão e mudanças de fuso ficam por conta da base de fusos dele
export async function monthStartUtc(month: string, timeZone: string): Promise<Date> {
    const local = `${month}-01 00:00:00`
    const [row] = await getDb().$queryRaw<{ start: string }[]>`
        SELECT to_char((${local}::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "start"`
    return new Date(row.start)
}

export async function monthRangeUtc(month: string, timeZone: string): Promise<{ start: Date, end: Date }> {
    const [start, end] = await Promise.all([monthStartUtc(month, timeZone), monthStartUtc(shiftMonth(month, 1), timeZone)])
    return { start, end }
}

type Decimalish = { toString(): string } | number | null

const money = (value: Decimalish) => toCents(Number(value ?? 0))

function emptyMonth(month: string): FiscalMonth {
    return {
        month,
        salesCount: 0,
        grossRevenue: 0,
        discounts: 0,
        salesTotal: 0,
        returns: 0,
        returnsCount: 0,
        netRevenue: 0,
        cancelledCount: 0,
        cancelledTotal: 0,
        purchasesTotal: 0,
        purchasesCount: 0,
    }
}

function toMethodTotals(rows: { method: PaymentMethod, amount: Decimalish, count: number }[]): FiscalMethodTotal[] {
    return rows
        .map(row => ({ method: row.method, amount: money(row.amount), count: Number(row.count) }))
        .filter(row => row.amount > 0)
        .sort((a, b) => b.amount - a.amount)
}

// Apuração do mês e dos 11 anteriores, toda agregada no banco. Agrupa pelo mês local (no fuso do caixa);
// vendas pendentes não entram, e as canceladas só aparecem na contagem de canceladas
export async function getFiscalReport(companyId: string, { month, timeZone }: FiscalPeriod): Promise<FiscalReport> {
    const db = getDb()
    const firstMonth = shiftMonth(month, -(MONTHS_IN_HISTORY - 1))
    const [windowStart, monthRange] = await Promise.all([
        monthStartUtc(firstMonth, timeZone),
        monthRangeUtc(month, timeZone),
    ])
    const windowEnd = monthRange.end

    const [sales, returns, purchases, payments, refunds] = await Promise.all([
        db.$queryRaw<{ month: string, salesCount: number, gross: Decimalish, discounts: Decimalish, total: Decimalish, cancelledCount: number, cancelledTotal: Decimalish }[]>`
            SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month",
                count(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "salesCount",
                sum("subtotal") FILTER (WHERE "status" = 'COMPLETED') AS "gross",
                sum("discount") FILTER (WHERE "status" = 'COMPLETED') AS "discounts",
                sum("total") FILTER (WHERE "status" = 'COMPLETED') AS "total",
                count(*) FILTER (WHERE "status" = 'CANCELLED')::int AS "cancelledCount",
                sum("total") FILTER (WHERE "status" = 'CANCELLED') AS "cancelledTotal"
            FROM "Sale"
            WHERE "companyId" = ${companyId} AND "createdAt" >= ${windowStart} AND "createdAt" < ${windowEnd}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, count: number, amount: Decimalish }[]>`
            SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month",
                count(*)::int AS "count", sum("amount") AS "amount"
            FROM "SaleReturn"
            WHERE "companyId" = ${companyId} AND "createdAt" >= ${windowStart} AND "createdAt" < ${windowEnd}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, count: number, total: Decimalish }[]>`
            SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month",
                count(*)::int AS "count", sum("total") AS "total"
            FROM "Purchase"
            WHERE "companyId" = ${companyId} AND "status" = 'RECEIVED' AND "createdAt" >= ${windowStart} AND "createdAt" < ${windowEnd}
            GROUP BY 1`,
        db.$queryRaw<{ method: PaymentMethod, amount: Decimalish, count: number }[]>`
            SELECT p."method" AS "method", sum(p."amount") AS "amount", count(DISTINCT s."id")::int AS "count"
            FROM "SalePayment" p
            JOIN "Sale" s ON s."id" = p."saleId"
            WHERE s."companyId" = ${companyId} AND s."status" = 'COMPLETED'
                AND s."createdAt" >= ${monthRange.start} AND s."createdAt" < ${monthRange.end}
            GROUP BY 1`,
        db.$queryRaw<{ method: PaymentMethod, amount: Decimalish, count: number }[]>`
            SELECT "refundMethod" AS "method", sum("amount") AS "amount", count(*)::int AS "count"
            FROM "SaleReturn"
            WHERE "companyId" = ${companyId} AND "createdAt" >= ${monthRange.start} AND "createdAt" < ${monthRange.end}
            GROUP BY 1`,
    ])

    const byMonth = new Map<string, FiscalMonth>()
    for (let i = 0; i < MONTHS_IN_HISTORY; i++) {
        const key = shiftMonth(firstMonth, i)
        byMonth.set(key, emptyMonth(key))
    }

    for (const row of sales) {
        const entry = byMonth.get(row.month)
        if (!entry) continue
        entry.salesCount = Number(row.salesCount)
        entry.grossRevenue = money(row.gross)
        entry.discounts = money(row.discounts)
        entry.salesTotal = money(row.total)
        entry.cancelledCount = Number(row.cancelledCount)
        entry.cancelledTotal = money(row.cancelledTotal)
    }
    for (const row of returns) {
        const entry = byMonth.get(row.month)
        if (!entry) continue
        entry.returns = money(row.amount)
        entry.returnsCount = Number(row.count)
    }
    for (const row of purchases) {
        const entry = byMonth.get(row.month)
        if (!entry) continue
        entry.purchasesTotal = money(row.total)
        entry.purchasesCount = Number(row.count)
    }

    const months = [...byMonth.values()]
    for (const entry of months) entry.netRevenue = toCents(entry.salesTotal - entry.returns)

    const current = byMonth.get(month)!
    const year = month.slice(0, 4)
    const sum = (list: FiscalMonth[]) => toCents(list.reduce((acc, entry) => acc + entry.netRevenue, 0))

    return {
        month,
        timeZone,
        current,
        months,
        yearToDate: sum(months.filter(entry => entry.month.startsWith(year))),
        last12Months: sum(months),
        averageTicket: current.salesCount > 0 ? toCents(current.salesTotal / current.salesCount) : 0,
        payments: toMethodTotals(payments),
        refunds: toMethodTotals(refunds),
    }
}