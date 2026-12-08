import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/_lib/db"
import { handleError, requireAccess } from "@/_lib/api"
import { contains, paginated, parseListQuery } from "@/_lib/pagination"
import { createdAtRange, parseDateParam } from "@/_lib/sales-query"
import { toStockMovement } from "@/_lib/stock"
import type { Prisma } from "@/generated/prisma/client"

const typeSchema = z.enum(["SALE", "SALE_CANCELLATION", "SALE_RETURN", "PURCHASE", "PURCHASE_CANCELLATION", "ADJUSTMENT"])

export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("stock.read")
        const query = parseListQuery(req, { fields: ["createdAt"] as const, default: "createdAt", order: "desc" })
        const params = new URL(req.url).searchParams

        const productId = params.get("productId")?.trim()
        const type = typeSchema.safeParse(params.get("type"))
        const createdAt = createdAtRange(parseDateParam(params, "from"), parseDateParam(params, "to"))

        const where: Prisma.StockMovementWhereInput = {
            companyId,
            ...(productId ? { productId } : {}),
            ...(type.success ? { type: type.data } : {}),
            ...(createdAt ? { createdAt } : {}),
            ...(query.q ? { OR: [{ productName: contains(query.q) }, { reason: contains(query.q) }] } : {}),
        }

        const db = getDb()
        const [movements, total] = await Promise.all([
            db.stockMovement.findMany({
                where,
                orderBy: [{ createdAt: query.order }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.stockMovement.count({ where }),
        ])
        return NextResponse.json(paginated(movements.map(toStockMovement), total, query))
    } catch (error) {
        return handleError(error)
    }
}