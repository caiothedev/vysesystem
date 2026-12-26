import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { createSale } from "@/_lib/create-sale"
import { FORBIDDEN, can } from "@/_lib/permissions"
import { saleInclude, toSale } from "@/_lib/serializers"
import { createSaleSchema } from "@/_lib/schemas"
import { contains, paginated, parseListQuery, parseNumericQuery } from "@/_lib/pagination"
import { saleListFilters } from "@/_lib/sales-query"
import type { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["createdAt", "number", "total", "subtotal", "discount", "customerName", "cashierName", "paymentMethod", "status"] as const

export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("sales.read")
        const query = parseListQuery(req, { fields: SORT_FIELDS, default: "createdAt", order: "desc" })
        const number = parseNumericQuery(query.q)

        const where: Prisma.SaleWhereInput = {
            companyId,
            ...saleListFilters(new URL(req.url).searchParams),
            ...(query.q ? {
                OR: [
                    { customerName: contains(query.q) },
                    { cashierName: contains(query.q) },
                    ...(number !== null ? [{ number }] : []),
                ],
            } : {}),
        }

        const db = getDb()
        const [sales, total] = await Promise.all([
            db.sale.findMany({
                where,
                include: saleInclude,
                orderBy: [{ [query.sortBy]: query.order }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.sale.count({ where }),
        ])
        return NextResponse.json(paginated(sales.map(toSale), total, query))
    } catch (error) {
        return handleError(error)
    }
}

// Regras em _lib/create-sale.ts. 201 quando a venda foi criada; 200 quando a chave de idempotência já tinha sido usada
// e a resposta é a venda registrada antes
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("sales.create")
        const data = await parseBody(req, createSaleSchema)
        if (data.status === "COMPLETED" && !can(ctx.role, "sales.complete")) throw new HttpError(FORBIDDEN, 403)

        const { sale, created } = await createSale(ctx, data)
        return NextResponse.json(toSale(sale), { status: created ? 201 : 200 })
    } catch (error) {
        return handleError(error)
    }
}
