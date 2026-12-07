import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { toSupplier } from "@/_lib/serializers"
import { supplierSchema } from "@/_lib/schemas"

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { companyId } = await requireAccess("suppliers.write")
        const { id } = await params
        const data = await parseBody(req, supplierSchema.partial())

        const db = getDb()
        // updateMany filtra pela empresa: um id de outra empresa não é alterado
        const { count } = await db.supplier.updateMany({ where: { id, companyId }, data })
        if (count === 0) throw new HttpError("Fornecedor não encontrado", 404)

        const supplier = await db.supplier.findUniqueOrThrow({ where: { id } })
        return NextResponse.json(toSupplier(supplier))
    } catch (error) {
        return handleError(error)
    }
}

// As entradas do fornecedor continuam no histórico: supplierId vira null e o nome fica salvo em supplierName
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("suppliers.write")
        const { id } = await params

        await getDb().$transaction(async (tx) => {
            const supplier = await tx.supplier.findFirst({ where: { id, companyId: ctx.companyId } })
            if (!supplier) throw new HttpError("Fornecedor não encontrado", 404)

            await tx.supplier.delete({ where: { id } })
            await recordAudit(tx, ctx, {
                action: "SUPPLIER_DELETED",
                entity: "Supplier",
                entityId: id,
                summary: `Fornecedor ${supplier.name} excluído`,
                details: { name: supplier.name, cnpj: supplier.cnpj },
            })
        })

        return new NextResponse(null, { status: 204 })
    } catch (error) {
        return handleError(error)
    }
}