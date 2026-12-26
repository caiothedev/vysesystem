import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { duplicateCodeError } from "@/_lib/products"
import { toProduct } from "@/_lib/serializers"
import { allowsFraction, productSchema } from "@/_lib/schemas"

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { companyId } = await requireAccess("products.write")
        const { id } = await params
        // O estoque só muda por movimentação (venda, entrada ou ajuste em /stock), nunca pela edição do produto
        const { quantityInStock: _, ...data } = await parseBody(req, productSchema.partial())

        const db = getDb()
        // Trocar de kg para unidade com 1,5 em estoque deixaria um saldo impossível de vender
        if (data.unit && !allowsFraction(data.unit)) {
            const current = await db.product.findFirst({ where: { id, companyId }, select: { quantityInStock: true } })
            if (current && !current.quantityInStock.isInteger()) {
                throw new HttpError(`Ajuste o estoque para um número inteiro antes de mudar a unidade para ${data.unit}`, 409)
            }
        }

        try {
            // updateMany filtra pela empresa: um id de outra empresa não é alterado
            const { count } = await db.product.updateMany({ where: { id, companyId }, data })
            if (count === 0) throw new HttpError("Produto não encontrado", 404)
        } catch (error) {
            throw duplicateCodeError(error)
        }

        const product = await db.product.findUniqueOrThrow({ where: { id } })
        return NextResponse.json(toProduct(product))
    } catch (error) {
        return handleError(error)
    }
}

// Os itens de vendas antigas continuam no histórico: productId vira null e o nome fica salvo em productName
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("products.write")
        const { id } = await params

        await getDb().$transaction(async (tx) => {
            const product = await tx.product.findFirst({ where: { id, companyId: ctx.companyId } })
            if (!product) throw new HttpError("Produto não encontrado", 404)

            await tx.product.delete({ where: { id } })
            await recordAudit(tx, ctx, {
                action: "PRODUCT_DELETED",
                entity: "Product",
                entityId: id,
                summary: `Produto ${product.code} - ${product.name} excluído`,
                details: { code: product.code, name: product.name, quantityInStock: Number(product.quantityInStock) },
            })
        })

        return new NextResponse(null, { status: 204 })
    } catch (error) {
        return handleError(error)
    }
}