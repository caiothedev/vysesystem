import "server-only"
import type { PaymentMethod, PeriodSummary, RankingEntry, SalesReport, SalesStats, SaleStatus } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"
import { getDb } from "@/_lib/db"
import { toCents } from "@/_lib/format"
import { toQuantity } from "@/_lib/schemas"

const RANKING_SIZE = 5

export type ReportBoundaries = {
    todayStart: Date
    weekStart: Date
    monthStart: Date
    // Início do período dos rankings; sem ele, todo o histórico
    periodStart?: Date
}

function completedSince(companyId: string, start?: Date): Prisma.SaleWhereInput {
    return { companyId, status: "COMPLETED", ...(start ? { createdAt: { gte: start } } : {}) }
}

// Receita líquida: o total das vendas menos o já reembolsado em devoluções
const net = (sum: { total: Prisma.Decimal | null, refundedTotal: Prisma.Decimal | null }) =>
    toCents(Number(sum.total ?? 0) - Number(sum.refundedTotal ?? 0))

async function summarize(where: Prisma.SaleWhereInput): Promise<PeriodSummary> {
    const result = await getDb().sale.aggregate({ where, _sum: { total: true, refundedTotal: true }, _count: true })
    return { revenue: net(result._sum), count: result._count }
}

// Relatório das vendas concluídas, todo calculado no banco (só os agregados trafegam). Os valores são líquidos
// das devoluções; as formas de pagamento somam o valor aplicado de cada forma (vendas divididas entram em todas)
export async function getSalesReport(companyId: string, bounds: ReportBoundaries): Promise<SalesReport> {
    const db = getDb()
    const period = completedSince(companyId, bounds.periodStart)

    const [today, week, month, periodSummary, employees, customers, products, payments, refunds] = await Promise.all([
        summarize(completedSince(companyId, bounds.todayStart)),
        summarize(completedSince(companyId, bounds.weekStart)),
        summarize(completedSince(companyId, bounds.monthStart)),
        summarize(period),
        // O nome fica gravado na venda, então o ranking continua certo mesmo depois de excluir o colaborador
        db.sale.groupBy({
            by: ["cashierId", "cashierName"],
            where: { ...period, OR: [{ cashierId: { not: null } }, { cashierName: { not: null } }] },
            _sum: { total: true, refundedTotal: true },
            _count: { _all: true },
            orderBy: { _sum: { total: "desc" } },
            take: RANKING_SIZE,
        }),
        db.sale.groupBy({
            by: ["customerId"],
            where: { ...period, customerId: { not: null } },
            _sum: { total: true, refundedTotal: true },
            _count: { _all: true },
            orderBy: { _sum: { total: "desc" } },
            take: RANKING_SIZE,
        }),
        db.saleItem.groupBy({
            by: ["productId", "productName"],
            where: { sale: period },
            _sum: { total: true, quantity: true, returnedTotal: true, returnedQuantity: true },
            orderBy: { _sum: { total: "desc" } },
            take: RANKING_SIZE,
        }),
        db.salePayment.groupBy({
            by: ["method"],
            where: { sale: period },
            _sum: { amount: true },
            _count: { _all: true },
        }),
        db.saleReturn.groupBy({
            by: ["refundMethod"],
            where: { sale: period },
            _sum: { amount: true },
        }),
    ])

    // Cliente excluído vira customerId null (SetNull), então todo id do ranking ainda existe na tabela
    const customerIds = customers.map(row => row.customerId).filter((id): id is string => id !== null)
    const customerRows = await db.client.findMany({ where: { companyId, id: { in: customerIds } }, select: { id: true, name: true } })
    const nameById = new Map(customerRows.map(client => [client.id, client.name]))

    const topEmployees: RankingEntry[] = employees.map(row => ({
        id: row.cashierId ?? `name:${row.cashierName}`,
        name: row.cashierName || `Colaborador #${row.cashierId}`,
        count: row._count._all,
        value: net(row._sum),
    }))

    const topCustomers: RankingEntry[] = customers.map(row => ({
        id: row.customerId!,
        name: nameById.get(row.customerId!) ?? `Cliente #${row.customerId}`,
        count: row._count._all,
        value: net(row._sum),
    }))

    const topProducts: RankingEntry[] = products.map(row => ({
        id: row.productId ?? `name:${row.productName}`,
        name: row.productName,
        count: toQuantity(Number(row._sum.quantity ?? 0) - Number(row._sum.returnedQuantity ?? 0)),
        value: toCents(Number(row._sum.total ?? 0) - Number(row._sum.returnedTotal ?? 0)),
    }))

    return {
        summary: { today, week, month, period: periodSummary },
        averageTicket: periodSummary.count > 0 ? toCents(periodSummary.revenue / periodSummary.count) : 0,
        topEmployees,
        topProducts,
        topCustomers,
        paymentMethods: payments
            .map(row => {
                const refunded = Number(refunds.find(refund => refund.refundMethod === row.method)?._sum.amount ?? 0)
                return {
                    method: row.method as PaymentMethod,
                    revenue: toCents(Number(row._sum.amount ?? 0) - refunded),
                    count: row._count._all,
                }
            })
            .sort((a, b) => b.revenue - a.revenue),
    }
}

// Quantidade e valor das vendas por status
export async function getSalesStats(companyId: string, where: Prisma.SaleWhereInput = {}): Promise<SalesStats> {
    const rows = await getDb().sale.groupBy({
        by: ["status"],
        where: { ...where, companyId },
        _sum: { total: true, refundedTotal: true },
        _count: { _all: true },
    })

    const byStatus: Record<SaleStatus, PeriodSummary> = {
        PENDING: { revenue: 0, count: 0 },
        COMPLETED: { revenue: 0, count: 0 },
        CANCELLED: { revenue: 0, count: 0 },
    }
    for (const row of rows) {
        byStatus[row.status] = { revenue: net(row._sum), count: row._count._all }
    }

    return { count: rows.reduce((sum, row) => sum + row._count._all, 0), byStatus }
}