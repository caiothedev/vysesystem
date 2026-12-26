import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { HttpError } from "@/_lib/errors"
import { moveStock } from "@/_lib/stock"
import { duplicateCodeError, findExactProduct } from "@/_lib/products"
import { toProduct } from "@/_lib/serializers"
import { barcodeVariants, isValidQuantity, productSchema } from "@/_lib/schemas"
import { contains, paginated, parseListQuery, parseNumericQuery } from "@/_lib/pagination"
import type { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["code", "name", "finalPrice", "unitCost", "quantityInStock", "weight", "createdAt"] as const

// ?q= (nome, código ou código de barras) &lowStock=true (no estoque mínimo ou abaixo dele)
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("products.read")
        const query = parseListQuery(req, { fields: SORT_FIELDS, default: "code" })
        const code = parseNumericQuery(query.q)
        const barcodes = barcodeVariants(query.q)
        const lowStock = new URL(req.url).searchParams.get("lowStock") === "true"
        const db = getDb()

        const where: Prisma.ProductWhereInput = {
            companyId,
            ...(lowStock ? { minStock: { gt: 0 }, quantityInStock: { lte: db.product.fields.minStock } } : {}),
            ...(query.q ? {
                OR: [
                    { name: contains(query.q) },
                    ...(code !== null ? [{ code }] : []),
                    ...(barcodes.length > 0 ? [{ barcode: { in: barcodes } }] : []),
                ],
            } : {}),
        }

        // Com o código exato, a lista é [produto do código, ...demais resultados] em todas as páginas
        const exact = query.q && !lowStock ? await findExactProduct(db, companyId, query.q) : null
        const rest: Prisma.ProductWhereInput = exact ? { AND: [where, { id: { not: exact.id } }] } : where
        const offset = exact ? 1 : 0

        const [products, total] = await Promise.all([
            db.product.findMany({
                where: rest,
                orderBy: [{ [query.sortBy]: query.order }, { id: "asc" }],
                skip: Math.max(0, query.skip - offset),
                take: query.page === 1 ? query.pageSize - offset : query.pageSize,
            }),
            db.product.count({ where }),
        ])

        const items = exact && query.page === 1 ? [exact, ...products] : products
        return NextResponse.json(paginated(items.map(toProduct), total, query))
    } catch (error) {
        return handleError(error)
    }
}

export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("products.write")
        const { code, quantityInStock, ...data } = await parseBody(req, productSchema)
        if (quantityInStock && !isValidQuantity(quantityInStock, data.unit)) {
            throw new HttpError(`Produto vendido em ${data.unit ?? "UN"}: use um estoque inteiro`, 400)
        }

        try {
            const product = await getDb().$transaction(async (tx) => {
                // Sem código informado, usa o próximo número depois do maior código da empresa
                const nextCode = code ?? ((await tx.product.aggregate({ where: { companyId: ctx.companyId }, _max: { code: true } }))._max.code ?? 0) + 1
                const created = await tx.product.create({ data: { ...data, code: nextCode, companyId: ctx.companyId } })

                if (!quantityInStock) return created
                await moveStock(tx, ctx, { productId: created.id, delta: quantityInStock, type: "ADJUSTMENT", reason: "Estoque inicial" })
                return tx.product.findUniqueOrThrow({ where: { id: created.id } })
            })
            return NextResponse.json(toProduct(product), { status: 201 })
        } catch (error) {
            throw duplicateCodeError(error)
        }
    } catch (error) {
        return handleError(error)
    }
}