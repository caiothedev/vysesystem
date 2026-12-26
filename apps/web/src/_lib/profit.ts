import "server-only"
import type { ProfitMonth, ProfitReport } from "@vysesystem/types"
import { getDb } from "@/_lib/db"
import { parseDateOnly } from "@/_lib/dates"
import { type FiscalPeriod, monthRangeUtc, monthStartUtc, shiftMonth } from "@/_lib/fiscal"
import { toCents } from "@/_lib/format"
import { toQuantity } from "@/_lib/schemas"

const MONTHS_IN_HISTORY = 12
const TOP_PRODUCTS = 10

type Decimalish = { toString(): string } | number | null

const money = (value: Decimalish) => toCents(Number(value ?? 0))

// Lucro por competência: vendas na data da venda (inclusive fiado ainda não recebido), devoluções na data da devolução
// e contas avulsas no mês do vencimento. Compras de mercadoria não entram como despesa: o custo delas aparece
// quando o item é vendido
export async function getProfitReport(companyId: string, { month, timeZone }: FiscalPeriod): Promise<ProfitReport> {
    const db = getDb()
    const firstMonth = shiftMonth(month, -(MONTHS_IN_HISTORY - 1))
    const [start, range] = await Promise.all([monthStartUtc(firstMonth, timeZone), monthRangeUtc(month, timeZone)])
    const end = range.end
    // dueDate é DATE, sem fuso
    const firstDue = parseDateOnly(`${firstMonth}-01`)
    const monthDue = parseDateOnly(`${month}-01`)
    const endDue = parseDateOnly(`${shiftMonth(month, 1)}-01`)

    const [sales, costs, returns, returnCosts, entries, products, productReturns, categories] = await Promise.all([
        db.$queryRaw<{ month: string, total: Decimalish }[]>`
            SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month", sum("total") AS "total"
            FROM "Sale"
            WHERE "companyId" = ${companyId} AND "status" = 'COMPLETED' AND "createdAt" >= ${start} AND "createdAt" < ${end}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, cost: Decimalish, missing: number }[]>`
            SELECT to_char((s."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month",
                sum(round(i."quantity" * i."unitCost", 2)) AS "cost",
                count(*) FILTER (WHERE i."unitCost" IS NULL OR i."unitCost" = 0)::int AS "missing"
            FROM "SaleItem" i JOIN "Sale" s ON s."id" = i."saleId"
            WHERE s."companyId" = ${companyId} AND s."status" = 'COMPLETED' AND s."createdAt" >= ${start} AND s."createdAt" < ${end}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, amount: Decimalish }[]>`
            SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month", sum("amount") AS "amount"
            FROM "SaleReturn"
            WHERE "companyId" = ${companyId} AND "createdAt" >= ${start} AND "createdAt" < ${end}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, cost: Decimalish }[]>`
            SELECT to_char((r."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}, 'YYYY-MM') AS "month",
                sum(round(ri."quantity" * i."unitCost", 2)) AS "cost"
            FROM "SaleReturnItem" ri
            JOIN "SaleReturn" r ON r."id" = ri."saleReturnId"
            JOIN "SaleItem" i ON i."id" = ri."saleItemId"
            WHERE r."companyId" = ${companyId} AND r."createdAt" >= ${start} AND r."createdAt" < ${end}
            GROUP BY 1`,
        db.$queryRaw<{ month: string, income: Decimalish, expenses: Decimalish }[]>`
            SELECT to_char("dueDate", 'YYYY-MM') AS "month",
                sum("amount") FILTER (WHERE "type" = 'RECEIVABLE' AND "saleId" IS NULL) AS "income",
                sum("amount") FILTER (WHERE "type" = 'PAYABLE' AND "purchaseId" IS NULL) AS "expenses"
            FROM "FinancialEntry"
            WHERE "companyId" = ${companyId} AND "status" <> 'CANCELLED' AND "dueDate" >= ${firstDue}::date AND "dueDate" < ${endDue}::date
            GROUP BY 1`,
        // O desconto da venda é rateado entre os itens pelo valor de cada um
        db.$queryRaw<{ id: string, name: string, quantity: Decimalish, revenue: Decimalish, cost: Decimalish }[]>`
            SELECT coalesce(i."productId", i."productName") AS "id", max(i."productName") AS "name", sum(i."quantity") AS "quantity",
                sum(CASE WHEN s."subtotal" > 0 THEN i."total" * s."total" / s."subtotal" ELSE 0 END) AS "revenue",
                sum(i."quantity" * coalesce(i."unitCost", 0)) AS "cost"
            FROM "SaleItem" i JOIN "Sale" s ON s."id" = i."saleId"
            WHERE s."companyId" = ${companyId} AND s."status" = 'COMPLETED' AND s."createdAt" >= ${range.start} AND s."createdAt" < ${end}
            GROUP BY 1`,
        db.$queryRaw<{ id: string, quantity: Decimalish, revenue: Decimalish, cost: Decimalish }[]>`
            SELECT coalesce(i."productId", i."productName") AS "id", sum(ri."quantity") AS "quantity",
                sum(CASE WHEN s."subtotal" > 0 THEN ri."total" * s."total" / s."subtotal" ELSE 0 END) AS "revenue",
                sum(ri."quantity" * coalesce(i."unitCost", 0)) AS "cost"
            FROM "SaleReturnItem" ri
            JOIN "SaleReturn" r ON r."id" = ri."saleReturnId"
            JOIN "Sale" s ON s."id" = r."saleId"
            JOIN "SaleItem" i ON i."id" = ri."saleItemId"
            WHERE r."companyId" = ${companyId} AND r."createdAt" >= ${range.start} AND r."createdAt" < ${end}
            GROUP BY 1`,
        db.financialEntry.groupBy({
            by: ["category"],
            where: { companyId, type: "PAYABLE", purchaseId: null, status: { not: "CANCELLED" }, dueDate: { gte: monthDue, lt: endDue } },
            _sum: { amount: true },
        }),
    ])

    const byMonth = <T extends { month: string }>(rows: T[]) => new Map(rows.map(row => [row.month, row]))
    const [salesOf, costsOf, returnsOf, returnCostsOf, entriesOf] = [byMonth(sales), byMonth(costs), byMonth(returns), byMonth(returnCosts), byMonth(entries)]

    const months = Array.from({ length: MONTHS_IN_HISTORY }, (_, index): ProfitMonth => {
        const key = shiftMonth(firstMonth, index)
        const netRevenue = toCents(money(salesOf.get(key)?.total ?? 0) - money(returnsOf.get(key)?.amount ?? 0))
        const costOfGoods = toCents(money(costsOf.get(key)?.cost ?? 0) - money(returnCostsOf.get(key)?.cost ?? 0))
        const grossProfit = toCents(netRevenue - costOfGoods)
        const otherIncome = money(entriesOf.get(key)?.income ?? 0)
        const expenses = money(entriesOf.get(key)?.expenses ?? 0)
        return {
            month: key,
            netRevenue,
            costOfGoods,
            grossProfit,
            otherIncome,
            expenses,
            netProfit: toCents(grossProfit + otherIncome - expenses),
            itemsWithoutCost: Number(costsOf.get(key)?.missing ?? 0),
        }
    })

    const returned = new Map(productReturns.map(row => [row.id, row]))
    const topProducts = products.map(row => {
        const back = returned.get(row.id)
        const revenue = toCents(Number(row.revenue) - Number(back?.revenue ?? 0))
        const cost = toCents(Number(row.cost) - Number(back?.cost ?? 0))
        return { id: row.id, name: row.name, quantity: toQuantity(Number(row.quantity) - Number(back?.quantity ?? 0)), revenue, cost, profit: toCents(revenue - cost) }
    }).sort((a, b) => b.profit - a.profit).slice(0, TOP_PRODUCTS)

    return {
        month,
        timeZone,
        current: months[months.length - 1],
        months,
        topProducts,
        expensesByCategory: categories
            .map(row => ({ category: row.category || "Sem categoria", amount: Number(row._sum.amount ?? 0) }))
            .sort((a, b) => b.amount - a.amount),
    }
}
