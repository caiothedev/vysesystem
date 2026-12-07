import "server-only"
import type { StockMovement as StockMovementDto } from "@vysesystem/types"
import type { Prisma, StockMovementType } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { HttpError } from "@/_lib/errors"

type MoveStockInput = {
    productId: string
    // Com sinal: positivo entra, negativo sai
    delta: number
    type: StockMovementType
    reason?: string
    saleId?: string
    purchaseId?: string
}

// Único caminho para mudar o estoque: atualiza o produto e grava a movimentação com o saldo resultante.
// Saídas usam o filtro gte para nunca deixar o estoque negativo, mesmo com operações simultâneas.
export async function moveStock(tx: Prisma.TransactionClient, ctx: AccessContext, input: MoveStockInput): Promise<number> {
    if (!Number.isInteger(input.delta) || input.delta === 0) throw new Error(`delta inválido: ${input.delta}`)

    const { count } = await tx.product.updateMany({
        where: {
            id: input.productId,
            companyId: ctx.companyId,
            ...(input.delta < 0 ? { quantityInStock: { gte: -input.delta } } : {}),
        },
        data: { quantityInStock: { increment: input.delta } },
    })

    // A linha atualizada fica travada até o fim da transação, então o saldo lido aqui é o que acabamos de gravar
    const product = await tx.product.findFirst({
        where: { id: input.productId, companyId: ctx.companyId },
        select: { name: true, quantityInStock: true },
    })
    if (!product) throw new HttpError("Produto não encontrado", 404)
    if (count === 0) throw new HttpError(`Estoque insuficiente para ${product.name}`, 409)

    await tx.stockMovement.create({
        data: {
            companyId: ctx.companyId,
            productId: input.productId,
            productName: product.name,
            type: input.type,
            quantity: input.delta,
            balanceAfter: product.quantityInStock,
            reason: input.reason,
            saleId: input.saleId,
            purchaseId: input.purchaseId,
            userId: ctx.userId,
            userName: ctx.userName,
        },
    })

    return product.quantityInStock
}

export function toStockMovement(movement: Prisma.StockMovementModel): StockMovementDto {
    return {
        id: movement.id,
        productId: movement.productId ?? undefined,
        productName: movement.productName,
        type: movement.type,
        quantity: movement.quantity,
        balanceAfter: movement.balanceAfter,
        reason: movement.reason ?? undefined,
        saleId: movement.saleId ?? undefined,
        purchaseId: movement.purchaseId ?? undefined,
        userName: movement.userName ?? undefined,
        createdAt: movement.createdAt.toISOString(),
    }
}