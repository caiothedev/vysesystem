import "server-only"
import type { StockMovement as StockMovementDto } from "@vysesystem/types"
import type { Prisma, StockMovementType } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { HttpError } from "@/_lib/errors"
import { allowsFraction, toQuantity } from "@/_lib/schemas"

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
    if (toQuantity(input.delta) !== input.delta || input.delta === 0) throw new Error(`delta inválido: ${input.delta}`)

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
        select: { name: true, unit: true, quantityInStock: true },
    })
    if (!product) throw new HttpError("Produto não encontrado", 404)
    if (count === 0) throw new HttpError(`Estoque insuficiente para ${product.name}`, 409)

    const balance = Number(product.quantityInStock)
    // Produto vendido por unidade não fica com saldo quebrado. Devolução e cancelamento passam: podem ser de uma
    // venda feita quando o produto ainda era por peso. Ajuste que zera a fração também passa
    const isEntry = input.type === "SALE" || input.type === "PURCHASE" || input.type === "ADJUSTMENT"
    if (isEntry && !allowsFraction(product.unit) && !Number.isInteger(input.delta) && !Number.isInteger(balance)) {
        throw new HttpError(`${product.name} é vendido em ${product.unit}: use uma quantidade inteira`, 400)
    }

    await tx.stockMovement.create({
        data: {
            companyId: ctx.companyId,
            productId: input.productId,
            productName: product.name,
            type: input.type,
            quantity: input.delta,
            balanceAfter: balance,
            reason: input.reason,
            saleId: input.saleId,
            purchaseId: input.purchaseId,
            userId: ctx.userId,
            userName: ctx.userName,
        },
    })

    return balance
}

export function toStockMovement(movement: Prisma.StockMovementModel): StockMovementDto {
    return {
        id: movement.id,
        productId: movement.productId ?? undefined,
        productName: movement.productName,
        type: movement.type,
        quantity: Number(movement.quantity),
        balanceAfter: Number(movement.balanceAfter),
        reason: movement.reason ?? undefined,
        saleId: movement.saleId ?? undefined,
        purchaseId: movement.purchaseId ?? undefined,
        userName: movement.userName ?? undefined,
        createdAt: movement.createdAt.toISOString(),
    }
}