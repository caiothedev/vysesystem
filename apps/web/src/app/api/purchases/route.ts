import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { nextNumber } from "@/_lib/counters"
import { toCents } from "@/_lib/format"
import { contains, paginated, parseListQuery, parseNumericQuery } from "@/_lib/pagination"
import { purchaseInclude, toPurchase } from "@/_lib/purchases"
import { createdAtRange, parseDateParam } from "@/_lib/sales-query"
import { createPurchaseSchema } from "@/_lib/schemas"
import { moveStock } from "@/_lib/stock"
import type { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["createdAt", "number", "total", "supplierName", "status"] as const
const statusSchema = z.enum(["RECEIVED", "CANCELLED"])

// ?supplierId=&status=&from=&to=&q= (busca no fornecedor, na nota e no número)
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("purchases.read")
        const query = parseListQuery(req, { fields: SORT_FIELDS, default: "createdAt", order: "desc" })
        const params = new URL(req.url).searchParams
        const number = parseNumericQuery(query.q)

        const supplierId = params.get("supplierId")?.trim()
        const status = statusSchema.safeParse(params.get("status"))
        const createdAt = createdAtRange(parseDateParam(params, "from"), parseDateParam(params, "to"))

        const where: Prisma.PurchaseWhereInput = {
            companyId,
            ...(supplierId ? { supplierId } : {}),
            ...(status.success ? { status: status.data } : {}),
            ...(createdAt ? { createdAt } : {}),
            ...(query.q ? {
                OR: [
                    { supplierName: contains(query.q) },
                    { invoiceNumber: contains(query.q) },
                    ...(number !== null ? [{ number }] : []),
                ],
            } : {}),
        }

        const db = getDb()
        const [purchases, total] = await Promise.all([
            db.purchase.findMany({
                where,
                include: purchaseInclude,
                orderBy: [{ [query.sortBy]: query.order }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.purchase.count({ where }),
        ])
        return NextResponse.json(paginated(purchases.map(toPurchase), total, query))
    } catch (error) {
        return handleError(error)
    }
}

// Entrada de mercadoria: soma ao estoque (movimentação PURCHASE) e, com updateCost, grava o custo pago no produto
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("purchases.write")
        const { companyId } = ctx
        const data = await parseBody(req, createPurchaseSchema)

        const purchase = await getDb().$transaction(async (tx) => {
            const supplier = await tx.supplier.findFirst({ where: { id: data.supplierId, companyId } })
            if (!supplier) throw new HttpError("Fornecedor não encontrado", 404)

            const productIds = [...new Set(data.items.map(item => item.productId))]
            const products = await tx.product.findMany({ where: { companyId, id: { in: productIds } } })
            const productById = new Map(products.map(product => [product.id, product]))

            const items = data.items.map(item => {
                const product = productById.get(item.productId)
                if (!product) throw new HttpError("Produto não encontrado", 404)
                return {
                    productId: product.id,
                    productName: product.name,
                    quantity: item.quantity,
                    unitCost: item.unitCost,
                    total: toCents(item.unitCost * item.quantity),
                }
            })

            const purchase = await tx.purchase.create({
                data: {
                    companyId,
                    number: await nextNumber(tx, companyId, "purchaseCounter"),
                    supplierId: supplier.id,
                    supplierName: supplier.name,
                    invoiceNumber: data.invoiceNumber,
                    notes: data.notes,
                    total: toCents(items.reduce((sum, item) => sum + item.total, 0)),
                    userId: ctx.userId,
                    userName: ctx.userName,
                    items: { create: items },
                },
            })

            for (const item of items) {
                await moveStock(tx, ctx, { productId: item.productId, delta: item.quantity, type: "PURCHASE", purchaseId: purchase.id })
                if (data.updateCost) {
                    await tx.product.update({ where: { id: item.productId }, data: { unitCost: item.unitCost } })
                }
            }

            return tx.purchase.findUniqueOrThrow({ where: { id: purchase.id }, include: purchaseInclude })
        })

        return NextResponse.json(toPurchase(purchase), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}