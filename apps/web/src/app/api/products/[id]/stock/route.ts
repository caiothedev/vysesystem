import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { toProduct } from "@/_lib/serializers"
import { stockAdjustmentSchema, toQuantity } from "@/_lib/schemas"
import { moveStock } from "@/_lib/stock"

// Ajuste manual de estoque: { quantity: 5, reason: "Inventário" } soma 5; quantity negativa retira
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("stock.adjust")
        const { id } = await params
        const { quantity, reason } = await parseBody(req, stockAdjustmentSchema)

        const product = await getDb().$transaction(async (tx) => {
            const balance = await moveStock(tx, ctx, { productId: id, delta: quantity, type: "ADJUSTMENT", reason })
            const product = await tx.product.findUniqueOrThrow({ where: { id } })
            await recordAudit(tx, ctx, {
                action: "STOCK_ADJUSTED",
                entity: "Product",
                entityId: id,
                summary: `Estoque de ${product.name} ajustado em ${quantity > 0 ? "+" : ""}${quantity} (${reason})`,
                details: { from: toQuantity(balance - quantity), to: balance, delta: quantity, reason },
            })
            return product
        })

        return NextResponse.json(toProduct(product))
    } catch (error) {
        return handleError(error)
    }
}