import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { purchaseInclude, toPurchase } from "@/_lib/purchases"
import { updatePurchaseStatusSchema } from "@/_lib/schemas"
import { moveStock } from "@/_lib/stock"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { companyId } = await requireAccess("purchases.read")
        const { id } = await params

        const purchase = await getDb().purchase.findFirst({ where: { id, companyId }, include: purchaseInclude })
        if (!purchase) throw new HttpError("Entrada não encontrada", 404)

        return NextResponse.json(toPurchase(purchase))
    } catch (error) {
        return handleError(error)
    }
}

// Cancelar a entrada tira do estoque o que ela tinha somado. Se parte já foi vendida, o estoque não basta e
// o cancelamento é recusado (409): ajuste o estoque antes. O custo dos produtos não volta ao anterior
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("purchases.write")
        const { id } = await params
        await parseBody(req, updatePurchaseStatusSchema)

        const purchase = await getDb().$transaction(async (tx) => {
            const current = await tx.purchase.findFirst({ where: { id, companyId: ctx.companyId }, include: { items: true } })
            if (!current) throw new HttpError("Entrada não encontrada", 404)
            if (current.status === "CANCELLED") throw new HttpError("Esta entrada já foi cancelada", 409)

            // Sem a chave, o XML da mesma nota pode ser importado de novo
            // O updateMany com status RECEIVED evita cancelar duas vezes com requisições simultâneas
            const { count } = await tx.purchase.updateMany({ where: { id, status: "RECEIVED" }, data: { status: "CANCELLED", invoiceKey: null } })
            if (count === 0) throw new HttpError("Esta entrada já foi cancelada", 409)

            const paid = await tx.financialEntry.findFirst({ where: { purchaseId: id, paidAmount: { gt: 0 } } })
            if (paid) throw new HttpError("Esta entrada tem contas já pagas. Estorne os pagamentos no Financeiro antes de cancelar.", 409)
            await tx.financialEntry.updateMany({ where: { purchaseId: id, status: "OPEN" }, data: { status: "CANCELLED", settledAt: new Date() } })

            for (const item of current.items) {
                if (item.productId === null) continue
                await moveStock(tx, ctx, { productId: item.productId, delta: -Number(item.quantity), type: "PURCHASE_CANCELLATION", purchaseId: id })
            }

            await recordAudit(tx, ctx, {
                action: "PURCHASE_CANCELLED",
                entity: "Purchase",
                entityId: id,
                summary: `Entrada #${current.number} de ${current.supplierName} cancelada`,
                details: { number: current.number, supplierName: current.supplierName, total: Number(current.total) },
            })

            return tx.purchase.findUniqueOrThrow({ where: { id }, include: purchaseInclude })
        })

        return NextResponse.json(toPurchase(purchase))
    } catch (error) {
        return handleError(error)
    }
}