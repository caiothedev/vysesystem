import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { importProducts } from "@/_lib/imports/products"
import { FORBIDDEN, can } from "@/_lib/permissions"
import { duplicateCodeError } from "@/_lib/products"
import { importProductsSchema } from "@/_lib/schemas"

// Até 2.000 linhas numa transação só: o limite padrão do Prisma (5 s) não basta
const TRANSACTION_TIMEOUT_MS = 120_000

// Importa produtos de um CSV ou do XML de uma NF-e. Sem commit, só devolve o que seria feito
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("products.write")
        const data = await parseBody(req, importProductsSchema)
        if (data.format === "nfe" && data.registerPurchase && !can(ctx.role, "purchases.write")) throw new HttpError(FORBIDDEN, 403)

        try {
            const result = await getDb().$transaction(tx => importProducts(tx, ctx, data), { timeout: TRANSACTION_TIMEOUT_MS })
            return NextResponse.json(result, { status: data.commit ? 201 : 200 })
        } catch (error) {
            throw duplicateCodeError(error)
        }
    } catch (error) {
        return handleError(error)
    }
}
