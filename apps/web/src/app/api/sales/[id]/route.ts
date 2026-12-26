import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { cancelSaleCredit, chargeStoreCredit } from "@/_lib/finance"
import { lockOpenRegisterId } from "@/_lib/cash"
import { FORBIDDEN, can } from "@/_lib/permissions"
import { moveStock } from "@/_lib/stock"
import { saleInclude, toSale } from "@/_lib/serializers"
import { canChangeSaleStatus, stockEffect } from "@/_lib/sales"
import { updateSaleStatusSchema } from "@/_lib/schemas"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { companyId } = await requireAccess("sales.read")
        const { id } = await params

        const sale = await getDb().sale.findFirst({ where: { id, companyId }, include: saleInclude })
        if (!sale) throw new HttpError("Venda não encontrada", 404)

        return NextResponse.json(toSale(sale))
    } catch (error) {
        return handleError(error)
    }
}

// As regras de transição e de estoque ficam em _lib/sales.ts. Concluir exige sales.complete; cancelar, sales.cancel
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("sales.read")
        const { companyId } = ctx
        const { id } = await params
        const { status } = await parseBody(req, updateSaleStatusSchema)
        if (status === "COMPLETED" && !can(ctx.role, "sales.complete")) throw new HttpError(FORBIDDEN, 403)
        if (status === "CANCELLED" && !can(ctx.role, "sales.cancel")) throw new HttpError(FORBIDDEN, 403)

        const sale = await getDb().$transaction(async (tx) => {
            const current = await tx.sale.findFirst({ where: { id, companyId }, include: { items: true, invoice: true, payments: true } })
            if (!current) throw new HttpError("Venda não encontrada", 404)
            if (current.status === status) return tx.sale.findUniqueOrThrow({ where: { id }, include: saleInclude })

            if (!canChangeSaleStatus(current.status, status)) throw new HttpError("Não é possível alterar o status desta venda", 409)

            if (status === "CANCELLED" && (current.invoice?.status === "AUTHORIZED" || current.invoice?.status === "PROCESSING")) {
                throw new HttpError("Esta venda tem NFC-e. Cancele a NFC-e antes de cancelar a venda.", 409)
            }

            if (status === "CANCELLED" && Number(current.refundedTotal) > 0) {
                throw new HttpError("Venda com devolução não pode ser cancelada. Devolva os itens restantes.", 409)
            }

            // O updateMany com o status lido evita aplicar a mesma transição duas vezes com requisições simultâneas
            const { count } = await tx.sale.updateMany({
                where: { id, status: current.status },
                data: {
                    status,
                    // Venda pendente concluída agora entra no caixa aberto de quem concluiu
                    ...(status === "COMPLETED" && !current.cashRegisterId ? { cashRegisterId: await lockOpenRegisterId(tx, ctx) } : {}),
                },
            })
            if (count === 0) throw new HttpError("A venda foi alterada por outra pessoa. Atualize e tente de novo.", 409)

            // Itens de produtos já excluídos (productId nulo) não mexem no estoque
            const stockItems = current.items.filter(item => item.productId !== null)
            const effect = stockEffect(current.status, status)

            for (const item of effect ? stockItems : []) {
                await moveStock(tx, ctx, {
                    productId: item.productId!,
                    delta: effect === "decrement" ? -Number(item.quantity) : Number(item.quantity),
                    type: effect === "decrement" ? "SALE" : "SALE_CANCELLATION",
                    saleId: id,
                })
            }

            // Fiado: a dívida nasce quando a venda é concluída e some se ela for cancelada
            if (status === "COMPLETED") {
                const credit = current.payments.find(payment => payment.method === "STORE_CREDIT")
                await chargeStoreCredit(tx, ctx, current, Number(credit?.amount ?? 0))
            }

            if (status === "CANCELLED") {
                await cancelSaleCredit(tx, id)
                await recordAudit(tx, ctx, {
                    action: "SALE_CANCELLED",
                    entity: "Sale",
                    entityId: id,
                    summary: `Venda #${current.number} cancelada`,
                    details: { number: current.number, from: current.status, total: Number(current.total) },
                })
            }

            return tx.sale.findUniqueOrThrow({ where: { id }, include: saleInclude })
        })

        return NextResponse.json(toSale(sale))
    } catch (error) {
        return handleError(error)
    }
}