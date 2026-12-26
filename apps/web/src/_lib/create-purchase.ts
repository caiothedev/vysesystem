import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { nextNumber } from "@/_lib/counters"
import { HttpError } from "@/_lib/errors"
import { createEntries } from "@/_lib/finance"
import { toCents } from "@/_lib/format"
import { purchaseInclude } from "@/_lib/purchases"
import { isValidQuantity, lineTotal } from "@/_lib/schemas"
import { moveStock } from "@/_lib/stock"

export type PurchaseInput = {
    supplier: { id: string, name: string }
    // total: valor exato da linha, quando a nota traz um custo que não cabe em 2 casas
    items: { product: { id: string, name: string, unit: string }, quantity: number, unitCost: number, total?: number }[]
    invoiceNumber?: string | null
    invoiceKey?: string
    notes?: string | null
    updateCost: boolean
    // Contas a pagar da compra a prazo. As parcelas são divididas do total; as duplicatas vêm prontas da nota
    payable?: { dueDate: Date, installments: number }
    duplicates?: { dueDate: Date, amount: number }[]
}

// Entrada de mercadoria: soma ao estoque (movimentação PURCHASE), grava o custo pago no produto (updateCost)
// e gera as contas a pagar. Usada pelo lançamento manual e pela importação do XML da NF-e
export async function insertPurchase(tx: Prisma.TransactionClient, ctx: AccessContext, input: PurchaseInput) {
    const items = input.items.map(({ product, quantity, unitCost, total }) => {
        if (!isValidQuantity(quantity, product.unit)) {
            throw new HttpError(`${product.name} é controlado em ${product.unit}: use uma quantidade inteira`, 400)
        }
        return {
            productId: product.id,
            productName: product.name,
            quantity,
            unitCost,
            total: total ?? lineTotal(unitCost, quantity),
        }
    })
    const total = toCents(items.reduce((sum, item) => sum + item.total, 0))

    const purchase = await tx.purchase.create({
        data: {
            companyId: ctx.companyId,
            number: await nextNumber(tx, ctx.companyId, "purchaseCounter"),
            supplierId: input.supplier.id,
            supplierName: input.supplier.name,
            invoiceNumber: input.invoiceNumber,
            invoiceKey: input.invoiceKey,
            notes: input.notes,
            total,
            userId: ctx.userId,
            userName: ctx.userName,
            items: { create: items },
        },
    })

    for (const item of items) {
        await moveStock(tx, ctx, { productId: item.productId, delta: item.quantity, type: "PURCHASE", purchaseId: purchase.id })
        if (input.updateCost) {
            await tx.product.update({ where: { id: item.productId }, data: { unitCost: item.unitCost } })
        }
    }

    const entry = {
        type: "PAYABLE" as const,
        description: `Compra #${purchase.number}${input.invoiceNumber ? ` (nota ${input.invoiceNumber})` : ""}`,
        category: "Mercadorias",
        supplierId: input.supplier.id,
        partyName: input.supplier.name,
        purchaseId: purchase.id,
    }
    if (input.payable && total > 0) {
        await createEntries(tx, ctx, { ...entry, amount: total, ...input.payable })
    }
    for (const duplicate of input.duplicates ?? []) {
        await createEntries(tx, ctx, { ...entry, ...duplicate })
    }

    return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: purchaseInclude })
}
