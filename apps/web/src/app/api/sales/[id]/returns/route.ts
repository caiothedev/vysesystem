import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { lockOpenRegisterId } from "@/_lib/cash"
import { refundSaleCredit } from "@/_lib/finance"
import { paymentMethodLabel } from "@/_lib/constants"
import { moveStock } from "@/_lib/stock"
import { saleInclude, toSale } from "@/_lib/serializers"
import { countUnits, createSaleReturnSchema, planRefund } from "@/_lib/schemas"
import { toCents } from "@/_lib/format"

// Devolução parcial ou total de itens de uma venda concluída: os itens voltam ao estoque (SALE_RETURN)
// e o reembolso, com o desconto da venda rateado, fica registrado no caixa aberto de quem devolveu.
// Reembolso em dinheiro sai do esperado desse caixa
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("sales.return")
        const { companyId } = ctx
        const { id } = await params
        const data = await parseBody(req, createSaleReturnSchema)

        const sale = await getDb().$transaction(async (tx) => {
            // Trava a venda: duas devoluções simultâneas não podem devolver o mesmo item duas vezes
            await tx.$queryRaw`SELECT "id" FROM "Sale" WHERE "id" = ${id} AND "companyId" = ${companyId} FOR UPDATE`
            const current = await tx.sale.findFirst({ where: { id, companyId }, include: { items: true } })
            if (!current) throw new HttpError("Venda não encontrada", 404)
            if (current.status !== "COMPLETED") throw new HttpError("Só vendas concluídas podem ter itens devolvidos", 409)

            const plan = planRefund(
                { subtotal: Number(current.subtotal), total: Number(current.total), refundedTotal: Number(current.refundedTotal) },
                current.items.map(item => ({ id: item.id, quantity: Number(item.quantity), returnedQuantity: Number(item.returnedQuantity), unitPrice: Number(item.unitPrice), unit: item.unit })),
                data.items,
            )
            if (!plan.ok) throw new HttpError(plan.error, 400)

            const cashRegisterId = await lockOpenRegisterId(tx, ctx)
            await refundSaleCredit(tx, current, plan.amount, data.refundMethod)

            const itemById = new Map(current.items.map(item => [item.id, item]))
            const created = await tx.saleReturn.create({
                data: {
                    companyId,
                    saleId: id,
                    amount: plan.amount,
                    refundMethod: data.refundMethod,
                    reason: data.reason,
                    cashRegisterId,
                    userId: ctx.userId,
                    userName: ctx.userName,
                    items: {
                        create: plan.items.map(entry => {
                            const item = itemById.get(entry.saleItemId)!
                            return {
                                saleItemId: item.id,
                                productName: item.productName,
                                quantity: entry.quantity,
                                unitPrice: item.unitPrice,
                                total: entry.total,
                            }
                        }),
                    },
                },
            })

            for (const entry of plan.items) {
                const item = itemById.get(entry.saleItemId)!
                await tx.saleItem.update({
                    where: { id: item.id },
                    data: {
                        returnedQuantity: { increment: entry.quantity },
                        returnedTotal: { increment: entry.total },
                    },
                })
                // Produto já excluído (productId nulo) não volta ao estoque
                if (item.productId) {
                    await moveStock(tx, ctx, {
                        productId: item.productId,
                        delta: entry.quantity,
                        type: "SALE_RETURN",
                        reason: data.reason,
                        saleId: id,
                    })
                }
            }

            await tx.sale.update({ where: { id }, data: { refundedTotal: toCents(Number(current.refundedTotal) + plan.amount) } })

            const count = countUnits(plan.items.map(entry => ({ quantity: entry.quantity, unit: itemById.get(entry.saleItemId)!.unit })))
            await recordAudit(tx, ctx, {
                action: "SALE_RETURNED",
                entity: "Sale",
                entityId: id,
                summary: `Devolução de ${count} ${count === 1 ? "item" : "itens"} da venda #${current.number}`,
                details: {
                    number: current.number,
                    returnId: created.id,
                    amount: plan.amount,
                    refundMethod: paymentMethodLabel(data.refundMethod),
                    reason: data.reason,
                },
            })

            return tx.sale.findUniqueOrThrow({ where: { id }, include: saleInclude })
        })

        return NextResponse.json(toSale(sale), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}