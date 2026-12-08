import "server-only"
import type { CashMovement, CashRegister, CashRegisterDetails, CashRegisterSummary, PaymentMethod } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { can } from "@/_lib/permissions"
import { HttpError } from "@/_lib/errors"
import { toCents } from "@/_lib/format"

type Db = Prisma.TransactionClient

// Chave única enquanto o caixa está aberto: um caixa aberto por usuário em cada empresa
export function openKey(ctx: Pick<AccessContext, "companyId" | "userId">) {
    return `${ctx.companyId}:${ctx.userId}`
}

// Caixa aberto do usuário logado, se houver
export function findOpenRegister(db: Db, ctx: Pick<AccessContext, "companyId" | "userId">) {
    return db.cashRegister.findUnique({ where: { openKey: openKey(ctx) } })
}

// Id do caixa aberto do usuário, travado em modo compartilhado até o fim da transação: usado pelas vendas.
// Se o fechamento chegar antes, a venda espera e, como openKey vira null, não entra no caixa já fechado
export async function lockOpenRegisterId(db: Db, ctx: Pick<AccessContext, "companyId" | "userId">): Promise<string | null> {
    const rows = await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CashRegister" WHERE "openKey" = ${openKey(ctx)} FOR SHARE`
    return rows[0]?.id ?? null
}

// Caixa aberto que o usuário pode operar, travado até o fim da transação (sangria, suprimento, fechamento)
export async function lockRegisterForUpdate(db: Db, ctx: AccessContext, id: string) {
    await db.$queryRaw`SELECT "id" FROM "CashRegister" WHERE "id" = ${id} FOR UPDATE`
    const register = await findVisibleRegister(db, ctx, id)
    if (register.status !== "OPEN") throw new HttpError("Este caixa já foi fechado", 409)
    return register
}

// Caixa da empresa que o usuário pode ver: o próprio, ou qualquer um com cash.manage
export async function findVisibleRegister(db: Db, ctx: AccessContext, id: string) {
    const register = await db.cashRegister.findFirst({ where: { id, companyId: ctx.companyId } })
    if (!register || (register.openedById !== ctx.userId && !can(ctx.role, "cash.manage"))) {
        throw new HttpError("Caixa não encontrado", 404)
    }
    return register
}

// Totais calculados no banco. Só vendas concluídas contam; uma venda cancelada com o caixa aberto
// sai da conta (o dinheiro foi devolvido ao cliente). Vendas divididas entram em cada forma pelo valor aplicado
// (dinheiro já sem o troco). Reembolsos de devoluções feitas neste caixa saem do total, e os em dinheiro, do esperado.
// Consultas em sequência: dentro de transação há uma só conexão
export async function getCashSummary(db: Db, register: Prisma.CashRegisterModel): Promise<CashRegisterSummary> {
    const byPayment = await db.salePayment.groupBy({
        by: ["method"],
        where: { sale: { cashRegisterId: register.id, status: "COMPLETED" } },
        _sum: { amount: true },
    })
    const salesCount = await db.sale.count({ where: { cashRegisterId: register.id, status: "COMPLETED" } })
    const byRefund = await db.saleReturn.groupBy({
        by: ["refundMethod"],
        where: { cashRegisterId: register.id },
        _sum: { amount: true },
        _count: { _all: true },
    })
    const byMovement = await db.cashMovement.groupBy({
        by: ["type"],
        where: { cashRegisterId: register.id },
        _sum: { amount: true },
    })

    const salesByPaymentMethod: Partial<Record<PaymentMethod, number>> = {}
    let salesTotal = 0
    for (const row of byPayment) {
        const total = Number(row._sum.amount ?? 0)
        salesByPaymentMethod[row.method] = total
        salesTotal += total
    }

    const refundsByPaymentMethod: Partial<Record<PaymentMethod, number>> = {}
    let refundsTotal = 0
    let refundsCount = 0
    for (const row of byRefund) {
        const total = Number(row._sum.amount ?? 0)
        refundsByPaymentMethod[row.refundMethod] = total
        refundsTotal += total
        refundsCount += row._count._all
    }

    const sumOf = (type: "DEPOSIT" | "WITHDRAWAL") => Number(byMovement.find(row => row.type === type)?._sum.amount ?? 0)
    const deposits = sumOf("DEPOSIT")
    const withdrawals = sumOf("WITHDRAWAL")
    const moneyIn = (salesByPaymentMethod.MONEY ?? 0) - (refundsByPaymentMethod.MONEY ?? 0)

    return {
        salesCount,
        salesTotal: toCents(salesTotal),
        salesByPaymentMethod,
        refundsCount,
        refundsTotal: toCents(refundsTotal),
        refundsByPaymentMethod,
        deposits,
        withdrawals,
        expectedCash: toCents(Number(register.openingAmount) + deposits - withdrawals + moneyIn),
    }
}

export function toCashRegister(register: Prisma.CashRegisterModel): CashRegister {
    const optionalNumber = (value: Prisma.Decimal | null) => value === null ? undefined : Number(value)
    return {
        id: register.id,
        number: register.number,
        status: register.status,
        openedById: register.openedById ?? undefined,
        openedByName: register.openedByName,
        openingAmount: Number(register.openingAmount),
        openedAt: register.openedAt.toISOString(),
        closedByName: register.closedByName ?? undefined,
        closedAt: register.closedAt?.toISOString(),
        expectedAmount: optionalNumber(register.expectedAmount),
        closingAmount: optionalNumber(register.closingAmount),
        difference: optionalNumber(register.difference),
        notes: register.notes ?? undefined,
    }
}

export function toCashMovement(movement: Prisma.CashMovementModel): CashMovement {
    return {
        id: movement.id,
        type: movement.type,
        amount: Number(movement.amount),
        reason: movement.reason,
        userName: movement.userName,
        createdAt: movement.createdAt.toISOString(),
    }
}

// Caixa com totais e sangrias/suprimentos. Depois do fechamento, o esperado gravado no fechamento é o que vale
export async function getCashRegisterDetails(db: Db, register: Prisma.CashRegisterModel): Promise<CashRegisterDetails> {
    const summary = await getCashSummary(db, register)
    const movements = await db.cashMovement.findMany({ where: { cashRegisterId: register.id }, orderBy: { createdAt: "asc" } })
    return {
        ...toCashRegister(register),
        summary: register.expectedAmount === null ? summary : { ...summary, expectedCash: Number(register.expectedAmount) },
        movements: movements.map(toCashMovement),
    }
}