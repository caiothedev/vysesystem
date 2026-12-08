import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { lockOpenRegisterId } from "@/_lib/cash"
import { nextNumber } from "@/_lib/counters"
import { FORBIDDEN, can } from "@/_lib/permissions"
import { moveStock } from "@/_lib/stock"
import { saleInclude, toSale } from "@/_lib/serializers"
import { createSaleSchema, resolvePayments } from "@/_lib/schemas"
import { toCents } from "@/_lib/format"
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

// Venda concluída baixa o estoque (movimentação SALE) e entra no caixa aberto do operador, se houver.
// O pagamento pode ser dividido em várias formas; dinheiro acima do total vira troco (regras em resolvePayments)
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("sales.create")
        const { companyId } = ctx
        const data = await parseBody(req, createSaleSchema)
        if (data.status === "COMPLETED" && !can(ctx.role, "sales.complete")) throw new HttpError(FORBIDDEN, 403)

        const sale = await getDb().$transaction(async (tx) => {
            // Preços vêm do banco, nunca do cliente
            const productIds = [...new Set(data.items.map(item => item.productId))]
            const products = await tx.product.findMany({ where: { companyId, id: { in: productIds } } })
            const productById = new Map(products.map(product => [product.id, product]))

            const items = data.items.map(item => {
                const product = productById.get(item.productId)
                if (!product) throw new HttpError("Produto não encontrado", 404)

                const unitPrice = Number(product.finalPrice)
                return {
                    productId: product.id,
                    productName: product.name,
                    quantity: item.quantity,
                    unitPrice,
                    total: toCents(unitPrice * item.quantity),
                }
            })

            const subtotal = toCents(items.reduce((sum, item) => sum + item.total, 0))
            if (data.discount > subtotal) throw new HttpError("Desconto maior que o subtotal", 400)
            const total = toCents(subtotal - data.discount)

            // Sem payments, o total inteiro vai na forma informada
            const payment = resolvePayments(total, data.payments ?? [{ method: data.paymentMethod!, amount: total }])
            if (!payment.ok) throw new HttpError(payment.error, 400)

            const cashier = data.cashierId
                ? await tx.employee.findFirst({ where: { id: data.cashierId, companyId } })
                : null
            if (data.cashierId && !cashier) throw new HttpError("Colaborador não encontrado", 404)

            const customer = data.customerId
                ? await tx.client.findFirst({ where: { id: data.customerId, companyId } })
                : null
            if (data.customerId && !customer) throw new HttpError("Cliente não encontrado", 404)

            const completed = data.status === "COMPLETED"
            const created = await tx.sale.create({
                data: {
                    companyId,
                    number: await nextNumber(tx, companyId, "saleCounter"),
                    subtotal,
                    discount: data.discount,
                    total,
                    change: payment.change,
                    paymentMethod: payment.primaryMethod,
                    payments: { create: payment.payments },
                    status: data.status,
                    cashierId: cashier?.id,
                    cashierName: cashier?.name,
                    customerId: customer?.id,
                    customerName: customer?.name,
                    cashRegisterId: completed ? await lockOpenRegisterId(tx, ctx) : null,
                    items: { create: items },
                },
            })

            // Sem estoque suficiente, moveStock lança 409 e a transação inteira (venda inclusa) é desfeita
            if (completed) {
                for (const item of items) {
                    await moveStock(tx, ctx, { productId: item.productId, delta: -item.quantity, type: "SALE", saleId: created.id })
                }
            }

            return tx.sale.findUniqueOrThrow({ where: { id: created.id }, include: saleInclude })
        })

        return NextResponse.json(toSale(sale), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}