import { handleError, requireAccess } from "@/_lib/api"
import { HttpError } from "@/_lib/errors"
import { monthRangeUtc, parseFiscalParams } from "@/_lib/fiscal"
import { getDb } from "@/_lib/db"
import { paymentMethodLabel } from "@/_lib/constants"
import { toCsv, csvMoney } from "@/_lib/csv"
import type { SaleStatus } from "@vysesystem/types"

const statusLabels: Record<SaleStatus, string> = {
    PENDING: "Pendente",
    COMPLETED: "Concluída",
    CANCELLED: "Cancelada",
}

// CSV do mês para o contador: GET /api/fiscal/export?month=2026-12&timeZone=America/Sao_Paulo&kind=sales|returns
// Vendas: concluídas e canceladas (pendentes não são venda ainda). Devoluções: pela data em que foram feitas
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("sales.report")
        const params = new URL(req.url).searchParams
        const { month, timeZone } = parseFiscalParams(params)
        const kind = params.get("kind") ?? "sales"
        if (kind !== "sales" && kind !== "returns") throw new HttpError("Parâmetro kind inválido (sales ou returns)", 400)

        const { start, end } = await monthRangeUtc(month, timeZone)
        const createdAt = { gte: start, lt: end }
        const date = new Intl.DateTimeFormat("pt-BR", { timeZone, dateStyle: "short" })
        const time = new Intl.DateTimeFormat("pt-BR", { timeZone, timeStyle: "short" })
        const db = getDb()

        let csv: string
        if (kind === "sales") {
            const sales = await db.sale.findMany({
                where: { companyId, createdAt, status: { in: ["COMPLETED", "CANCELLED"] } },
                include: { payments: { orderBy: { amount: "desc" } } },
                orderBy: { number: "asc" },
            })
            csv = toCsv(
                ["Número", "Data", "Hora", "Status", "Cliente", "Vendedor", "Subtotal", "Desconto", "Total", "Devolvido", "Pagamentos"],
                sales.map(sale => [
                    sale.number,
                    date.format(sale.createdAt),
                    time.format(sale.createdAt),
                    statusLabels[sale.status],
                    sale.customerName ?? "",
                    sale.cashierName ?? "",
                    csvMoney(sale.subtotal),
                    csvMoney(sale.discount),
                    csvMoney(sale.total),
                    csvMoney(sale.refundedTotal),
                    sale.payments.map(payment => `${paymentMethodLabel(payment.method)} ${csvMoney(payment.amount)}`).join(" + "),
                ]),
            )
        } else {
            const returns = await db.saleReturn.findMany({
                where: { companyId, createdAt },
                include: { sale: { select: { number: true } }, items: true },
                orderBy: { createdAt: "asc" },
            })
            csv = toCsv(
                ["Data", "Hora", "Venda", "Valor", "Forma de reembolso", "Motivo", "Responsável", "Itens"],
                returns.map(entry => [
                    date.format(entry.createdAt),
                    time.format(entry.createdAt),
                    entry.sale.number,
                    csvMoney(entry.amount),
                    paymentMethodLabel(entry.refundMethod),
                    entry.reason,
                    entry.userName,
                    entry.items.map(item => `${item.quantity}x ${item.productName}`).join(", "),
                ]),
            )
        }

        const filename = `${kind === "sales" ? "vendas" : "devolucoes"}-${month}.csv`
        return new Response(csv, {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Cache-Control": "no-store",
            },
        })
    } catch (error) {
        return handleError(error)
    }
}