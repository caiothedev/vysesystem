import "server-only"
import { createHash } from "node:crypto"
import type { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { lockOpenRegisterId } from "@/_lib/cash"
import { nextNumber } from "@/_lib/counters"
import { getDb } from "@/_lib/db"
import { HttpError } from "@/_lib/errors"
import { chargeStoreCredit, resolveCreditDueDate } from "@/_lib/finance"
import { formatCurrency, toCents } from "@/_lib/format"
import { type createSaleSchema, discountProblem, isValidQuantity, lineTotal, maxDiscount, resolvePayments } from "@/_lib/schemas"
import { saleInclude } from "@/_lib/serializers"
import { moveStock } from "@/_lib/stock"

type CreateSaleData = z.output<typeof createSaleSchema>

// Venda offline mais velha que isto provavelmente é relógio errado
const MAX_OFFLINE_AGE_MS = 30 * 24 * 60 * 60 * 1000
const CLOCK_TOLERANCE_MS = 5 * 60 * 1000

// Resumo do que define a venda. Fica de fora o que muda entre a tentativa online e o reenvio offline da mesma venda
function hashSale(data: CreateSaleData) {
    const content = {
        items: data.items.map(item => [item.productId, item.quantity]),
        discount: toCents(data.discount),
        payments: (data.payments ?? []).map(payment => [payment.method, payment.amount]),
        paymentMethod: data.paymentMethod ?? null,
        status: data.status,
        customerId: data.customerId ?? null,
    }
    return createHash("sha256").update(JSON.stringify(content)).digest("hex")
}

// Venda já gravada com esta chave. Chave repetida com outro conteúdo é erro de quem chamou: devolver a venda antiga
// faria o caixa achar que a nova foi registrada
async function findByKey(companyId: string, key: string, hash: string) {
    const existing = await getDb().sale.findUnique({
        where: { companyId_idempotencyKey: { companyId, idempotencyKey: key } },
        include: saleInclude,
    })
    if (!existing) return null
    if (existing.idempotencyHash !== hash) {
        throw new HttpError(`Este pedido já foi registrado como a venda #${existing.number}, com outros itens ou valores. Confira em Pedidos e comece uma venda nova.`, 409)
    }
    return existing
}

function offlineDate(ctx: AccessContext, offline: NonNullable<CreateSaleData["offline"]>) {
    if (offline.companyId !== ctx.companyId) throw new HttpError("Esta venda offline é de outra empresa. Troque a empresa ativa para enviá-la.", 409)
    const createdAt = new Date(offline.createdAt)
    const age = Date.now() - createdAt.getTime()
    if (age < -CLOCK_TOLERANCE_MS || age > MAX_OFFLINE_AGE_MS) throw new HttpError("Data da venda offline fora do intervalo aceito (últimos 30 dias)", 400)
    return createdAt
}

// Cria a venda, ou devolve a já criada com a mesma chave de idempotência (created: false).
// Concluída, baixa o estoque (movimentação SALE), entra no caixa aberto do operador e gera a conta a receber do fiado
export async function createSale(ctx: AccessContext, data: CreateSaleData) {
    const { companyId } = ctx
    const { idempotencyKey } = data
    const hash = hashSale(data)

    if (idempotencyKey) {
        const existing = await findByKey(companyId, idempotencyKey, hash)
        if (existing) return { sale: existing, created: false }
    }

    try {
        const sale = await getDb().$transaction(tx => insertSale(tx, ctx, data, hash))
        return { sale, created: true }
    } catch (error) {
        // Duas requisições simultâneas com a mesma chave: a segunda esbarra no índice único e recebe a venda da primeira
        if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const existing = await findByKey(companyId, idempotencyKey, hash)
            if (existing) return { sale: existing, created: false }
        }
        throw error
    }
}

async function insertSale(tx: Prisma.TransactionClient, ctx: AccessContext, data: CreateSaleData, hash: string) {
    const { companyId } = ctx
    const createdAt = data.offline ? offlineDate(ctx, data.offline) : undefined

    // Preços vêm do banco. O único caso em que o preço enviado conta é a venda offline, conferida logo abaixo
    const productIds = [...new Set(data.items.map(item => item.productId))]
    const products = await tx.product.findMany({ where: { companyId, id: { in: productIds } } })
    const productById = new Map(products.map(product => [product.id, product]))

    let currentSubtotal = 0
    const items = data.items.map(item => {
        const product = productById.get(item.productId)
        if (!product) throw new HttpError("Produto não encontrado", 404)
        if (!isValidQuantity(item.quantity, product.unit)) {
            throw new HttpError(`${product.name} é vendido em ${product.unit}: use uma quantidade inteira`, 400)
        }

        const currentPrice = Number(product.finalPrice)
        const unitPrice = data.offline ? item.unitPrice ?? currentPrice : currentPrice
        currentSubtotal += lineTotal(currentPrice, item.quantity)
        return {
            productId: product.id,
            productName: product.name,
            unit: product.unit,
            quantity: item.quantity,
            unitPrice,
            unitCost: product.unitCost,
            total: lineTotal(unitPrice, item.quantity),
        }
    })
    currentSubtotal = toCents(currentSubtotal)

    const subtotal = toCents(items.reduce((sum, item) => sum + item.total, 0))
    const discount = toCents(data.discount)
    const company = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { maxDiscountPercent: true } })
    const maxPercent = Number(company.maxDiscountPercent)
    const problem = discountProblem(subtotal, discount, maxPercent)
    if (problem) throw new HttpError(problem, 400)
    const total = toCents(subtotal - discount)

    // Preço antigo de venda offline não pode servir para furar o limite de desconto
    if (subtotal !== currentSubtotal && toCents(currentSubtotal - total) > maxDiscount(currentSubtotal, maxPercent)) {
        throw new HttpError(`Os preços mudaram: o total cobrado (${formatCurrency(total)}) fica abaixo do limite de desconto sobre o preço atual (${formatCurrency(currentSubtotal)})`, 409)
    }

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

    const credit = payment.payments.find(entry => entry.method === "STORE_CREDIT")
    if (credit && !customer) throw new HttpError("Venda fiado precisa de um cliente", 400)

    const completed = data.status === "COMPLETED"
    const created = await tx.sale.create({
        data: {
            companyId,
            number: await nextNumber(tx, companyId, "saleCounter"),
            subtotal,
            discount,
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
            creditDueDate: credit ? resolveCreditDueDate(data.creditDueDate) : null,
            idempotencyKey: data.idempotencyKey,
            idempotencyHash: data.idempotencyKey ? hash : null,
            offline: Boolean(data.offline),
            createdAt,
            items: { create: items },
        },
    })

    if (completed) {
        // Sem estoque suficiente, moveStock lança 409 e a transação inteira (venda inclusa) é desfeita
        for (const item of items) {
            await moveStock(tx, ctx, { productId: item.productId, delta: -item.quantity, type: "SALE", saleId: created.id })
        }
        await chargeStoreCredit(tx, ctx, created, credit?.amount ?? 0)
    }

    if (subtotal !== currentSubtotal) {
        await recordAudit(tx, ctx, {
            action: "OFFLINE_SALE_PRICE_CHANGED",
            entity: "Sale",
            entityId: created.id,
            summary: `Venda offline #${created.number} registrada com preços anteriores`,
            details: { number: created.number, charged: subtotal, current: currentSubtotal },
        })
    }

    return tx.sale.findUniqueOrThrow({ where: { id: created.id }, include: saleInclude })
}
