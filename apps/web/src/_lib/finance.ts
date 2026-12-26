import "server-only"
import type { ClientCredit, FinancialEntry, FinancialEntryType, FinancialSummary, FinancialTotals } from "@vysesystem/types"
import type { PaymentMethod, Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { findOpenRegister, getCashSummary, lockRegisterForUpdate } from "@/_lib/cash"
import { addDays, addMonths, parseDateOnly, toDateOnly } from "@/_lib/dates"
import { getDb } from "@/_lib/db"
import { HttpError } from "@/_lib/errors"
import { formatCurrency, toCents } from "@/_lib/format"
import { FORBIDDEN, can } from "@/_lib/permissions"

type Tx = Prisma.TransactionClient

const DEFAULT_CREDIT_DAYS = 30

export const financialEntryInclude = {
    payments: { orderBy: { paidAt: "asc" } },
} satisfies Prisma.FinancialEntryInclude

type EntryWithPayments = Prisma.FinancialEntryGetPayload<{ include: typeof financialEntryInclude }>

const remainingOf = (entry: { amount: Prisma.Decimal, paidAmount: Prisma.Decimal }) => toCents(Number(entry.amount) - Number(entry.paidAmount))

export function toFinancialEntry(entry: EntryWithPayments): FinancialEntry {
    return {
        id: entry.id,
        type: entry.type,
        status: entry.status,
        description: entry.description,
        category: entry.category,
        amount: Number(entry.amount),
        paidAmount: Number(entry.paidAmount),
        remaining: entry.status === "OPEN" ? remainingOf(entry) : 0,
        dueDate: toDateOnly(entry.dueDate),
        installment: entry.installment,
        installments: entry.installments,
        clientId: entry.clientId ?? undefined,
        supplierId: entry.supplierId ?? undefined,
        partyName: entry.partyName ?? undefined,
        saleId: entry.saleId ?? undefined,
        purchaseId: entry.purchaseId ?? undefined,
        userName: entry.userName,
        settledAt: entry.settledAt?.toISOString(),
        createdAt: entry.createdAt.toISOString(),
        payments: entry.payments.map(payment => ({
            id: payment.id,
            amount: Number(payment.amount),
            method: payment.method,
            fromCashRegister: payment.cashMovementId !== null,
            userName: payment.userName,
            paidAt: payment.paidAt.toISOString(),
        })),
    }
}

// O que o papel enxerga: quem não administra o financeiro só vê contas a receber de clientes (o fiado)
export function entryScope(ctx: AccessContext): Prisma.FinancialEntryWhereInput {
    return {
        companyId: ctx.companyId,
        ...(can(ctx.role, "finance.manage") ? {} : { type: "RECEIVABLE" as const, clientId: { not: null } }),
    }
}

export async function getFinancialSummary(ctx: AccessContext, today: Date): Promise<FinancialSummary> {
    const db = getDb()
    const totals = async (type: FinancialEntryType, dueDate?: Prisma.DateTimeFilter): Promise<FinancialTotals> => {
        const { _sum, _count } = await db.financialEntry.aggregate({
            where: { AND: [entryScope(ctx), { type, status: "OPEN", ...(dueDate ? { dueDate } : {}) }] },
            _sum: { amount: true, paidAmount: true },
            _count: { _all: true },
        })
        return { amount: toCents(Number(_sum.amount ?? 0) - Number(_sum.paidAmount ?? 0)), count: _count._all }
    }
    const side = async (type: FinancialEntryType) => {
        const [open, overdue, dueSoon] = await Promise.all([
            totals(type),
            totals(type, { lt: today }),
            totals(type, { gte: today, lte: addDays(today, 7) }),
        ])
        return { open, overdue, dueSoon }
    }
    const [payable, receivable] = await Promise.all([side("PAYABLE"), side("RECEIVABLE")])
    return { payable, receivable }
}

// Divide o valor em parcelas mensais; os centavos que sobram ficam na primeira
export function splitInstallments(amount: number, count: number, firstDue: Date): { amount: number, dueDate: Date, installment: number }[] {
    const cents = Math.round(amount * 100)
    const base = Math.floor(cents / count)
    return Array.from({ length: count }, (_, index) => ({
        amount: (index === 0 ? cents - base * (count - 1) : base) / 100,
        dueDate: addMonths(firstDue, index),
        installment: index + 1,
    }))
}

type CreateEntriesInput = {
    type: FinancialEntryType
    description: string
    category?: string
    amount: number
    dueDate: Date
    installments?: number
    clientId?: string | null
    supplierId?: string | null
    partyName?: string | null
    saleId?: string
    purchaseId?: string
}

export async function createEntries(tx: Tx, ctx: AccessContext, { amount, dueDate, installments = 1, category = "", ...input }: CreateEntriesInput) {
    if (Math.round(amount * 100) < installments) throw new HttpError("Valor baixo demais para esse número de parcelas", 400)
    const entries = []
    for (const part of splitInstallments(amount, installments, dueDate)) {
        entries.push(await tx.financialEntry.create({
            data: { ...input, ...part, category, installments, companyId: ctx.companyId, userId: ctx.userId, userName: ctx.userName },
            include: financialEntryInclude,
        }))
    }
    return entries
}

// --- Fiado ---

// O operador cadastra clientes, mas não define quanto cada um pode dever
export function assertCreditLimitAccess(ctx: AccessContext, data: { creditLimit?: number | null }) {
    if (data.creditLimit !== undefined && !can(ctx.role, "finance.manage")) throw new HttpError(FORBIDDEN, 403)
}

export async function clientCredit(db: Tx, client: { id: string, creditLimit: Prisma.Decimal | null }, today: Date): Promise<ClientCredit> {
    const open: Prisma.FinancialEntryWhereInput = { clientId: client.id, type: "RECEIVABLE", status: "OPEN" }
    const all = await db.financialEntry.aggregate({ where: open, _sum: { amount: true, paidAmount: true } })
    const late = await db.financialEntry.aggregate({ where: { ...open, dueDate: { lt: today } }, _sum: { amount: true, paidAmount: true } })
    const total = (sum: typeof all._sum) => toCents(Number(sum.amount ?? 0) - Number(sum.paidAmount ?? 0))
    const openAmount = total(all._sum)
    const limit = client.creditLimit === null ? undefined : Number(client.creditLimit)
    return {
        clientId: client.id,
        openAmount,
        overdueAmount: total(late._sum),
        limit,
        available: limit === undefined ? undefined : Math.max(0, toCents(limit - openAmount)),
    }
}

export function resolveCreditDueDate(value: string | undefined): Date {
    return value ? parseDateOnly(value) : addDays(parseDateOnly(toDateOnly(new Date())), DEFAULT_CREDIT_DAYS)
}

type CreditSale = { id: string, number: number, customerId: string | null, creditDueDate: Date | null }

// Transforma a parte fiada de uma venda concluída em conta a receber, conferindo o limite do cliente
export async function chargeStoreCredit(tx: Tx, ctx: AccessContext, sale: CreditSale, amount: number) {
    if (amount <= 0) return
    if (!sale.customerId) throw new HttpError("Venda fiado precisa de um cliente", 400)

    // Trava o cliente: duas vendas simultâneas não podem passar do limite juntas
    await tx.$queryRaw`SELECT "id" FROM "Client" WHERE "id" = ${sale.customerId} AND "companyId" = ${ctx.companyId} FOR UPDATE`
    const client = await tx.client.findFirst({ where: { id: sale.customerId, companyId: ctx.companyId } })
    if (!client) throw new HttpError("Venda fiado precisa de um cliente", 400)

    const credit = await clientCredit(tx, client, new Date())
    if (credit.available !== undefined && amount > credit.available) {
        throw new HttpError(`Limite de fiado de ${client.name} insuficiente: disponível ${formatCurrency(credit.available)}`, 409)
    }

    await createEntries(tx, ctx, {
        type: "RECEIVABLE",
        description: `Fiado da venda #${sale.number}`,
        category: "Fiado",
        amount,
        dueDate: sale.creditDueDate ?? resolveCreditDueDate(undefined),
        clientId: client.id,
        partyName: client.name,
        saleId: sale.id,
    })
}

async function lockSaleCredit(tx: Tx, saleId: string) {
    await tx.$queryRaw`SELECT "id" FROM "FinancialEntry" WHERE "saleId" = ${saleId} AND "status" <> 'CANCELLED' FOR UPDATE`
    return tx.financialEntry.findFirst({ where: { saleId, status: { not: "CANCELLED" } } })
}

// Cancelar a venda cancela o fiado; se o cliente já pagou parte, o dinheiro precisa voltar por devolução
export async function cancelSaleCredit(tx: Tx, saleId: string) {
    const entry = await lockSaleCredit(tx, saleId)
    if (!entry) return
    if (Number(entry.paidAmount) > 0) {
        throw new HttpError("O fiado desta venda já tem recebimentos. Estorne-os no Financeiro ou faça a devolução dos itens.", 409)
    }
    await tx.financialEntry.update({ where: { id: entry.id }, data: { status: "CANCELLED", settledAt: new Date() } })
}

// Devolução de venda com fiado: o que ainda não foi pago só pode ser abatido da dívida, nunca devolvido em dinheiro
export async function refundSaleCredit(
    tx: Tx,
    sale: { id: string, total: Prisma.Decimal, refundedTotal: Prisma.Decimal },
    amount: number,
    method: PaymentMethod,
) {
    const entry = await lockSaleCredit(tx, sale.id)
    const owed = entry?.status === "OPEN" ? remainingOf(entry) : 0

    if (method !== "STORE_CREDIT") {
        const received = toCents(Number(sale.total) - Number(sale.refundedTotal) - owed)
        if (amount > received) {
            throw new HttpError(`O cliente só pagou ${formatCurrency(received)} desta venda. Abata o restante do fiado, em uma devolução separada se for preciso.`, 409)
        }
        return
    }

    if (!entry || owed === 0) throw new HttpError("Esta venda não tem fiado em aberto", 409)
    if (amount > owed) {
        throw new HttpError(`O fiado em aberto desta venda é de ${formatCurrency(owed)}. Devolva o restante em outra forma, em uma devolução separada.`, 409)
    }
    const next = toCents(Number(entry.amount) - amount)
    const settled = next === Number(entry.paidAmount)
    await tx.financialEntry.update({
        where: { id: entry.id },
        data: {
            // Sem nada pago, a conta zerada vira cancelada e mantém o valor original no histórico
            ...(settled && next === 0 ? { status: "CANCELLED" as const } : { amount: next, ...(settled ? { status: "PAID" as const } : {}) }),
            ...(settled ? { settledAt: new Date() } : {}),
        },
    })
}

// --- Baixas ---

type PaymentInput = { amount: number, method: PaymentMethod, useCashRegister: boolean }

// Registra o pagamento (total ou parcial) de uma conta. Em dinheiro, com caixa aberto, entra ou sai da gaveta
export async function payEntry(tx: Tx, ctx: AccessContext, id: string, input: PaymentInput) {
    // Caixa antes da conta: é a ordem de travas das devoluções
    const open = input.method === "MONEY" && input.useCashRegister ? await findOpenRegister(tx, ctx) : null
    const register = open ? await lockRegisterForUpdate(tx, ctx, open.id) : null

    await tx.$queryRaw`SELECT "id" FROM "FinancialEntry" WHERE "id" = ${id} FOR UPDATE`
    const entry = await tx.financialEntry.findFirst({ where: { id, ...entryScope(ctx) } })
    if (!entry) throw new HttpError("Conta não encontrada", 404)
    if (entry.status !== "OPEN") throw new HttpError(entry.status === "PAID" ? "Esta conta já foi paga" : "Esta conta foi cancelada", 409)

    const remaining = remainingOf(entry)
    if (input.amount > remaining) throw new HttpError(`Valor maior que o restante da conta (${formatCurrency(remaining)})`, 400)

    let cashMovementId: string | undefined
    if (register) {
        const isPayable = entry.type === "PAYABLE"
        if (isPayable && input.amount > (await getCashSummary(tx, register)).expectedCash) {
            throw new HttpError("Não há dinheiro suficiente no caixa para este pagamento", 409)
        }
        const movement = await tx.cashMovement.create({
            data: {
                companyId: ctx.companyId,
                cashRegisterId: register.id,
                type: isPayable ? "WITHDRAWAL" : "DEPOSIT",
                amount: input.amount,
                reason: `${isPayable ? "Pagamento" : "Recebimento"}: ${entry.description}${entry.partyName ? ` (${entry.partyName})` : ""}`.slice(0, 200),
                userId: ctx.userId,
                userName: ctx.userName,
            },
        })
        cashMovementId = movement.id
    }

    await tx.financialPayment.create({
        data: { companyId: ctx.companyId, entryId: id, amount: input.amount, method: input.method, cashMovementId, userId: ctx.userId, userName: ctx.userName },
    })
    const settled = input.amount === remaining
    await recordAudit(tx, ctx, {
        action: "FINANCIAL_PAYMENT_RECORDED",
        entity: "FinancialEntry",
        entityId: id,
        summary: `${entry.type === "PAYABLE" ? "Pagamento" : "Recebimento"} de ${formatCurrency(input.amount)}: ${entry.description}`,
        details: { amount: input.amount, method: input.method, remaining: toCents(remaining - input.amount) },
    })
    return tx.financialEntry.update({
        where: { id },
        data: { paidAmount: { increment: input.amount }, ...(settled ? { status: "PAID", settledAt: new Date() } : {}) },
        include: financialEntryInclude,
    })
}

// Desfaz uma baixa lançada errada. Se o dinheiro passou por um caixa já fechado, o fechamento não pode mudar
export async function reversePayment(tx: Tx, ctx: AccessContext, entryId: string, paymentId: string) {
    const target = await tx.financialPayment.findFirst({
        where: { id: paymentId, entryId, companyId: ctx.companyId },
        include: { cashMovement: true },
    })
    if (!target) throw new HttpError("Pagamento não encontrado", 404)

    const movement = target.cashMovement
    if (movement) {
        const register = await lockRegisterForUpdate(tx, ctx, movement.cashRegisterId).catch(() => {
            throw new HttpError("O caixa deste pagamento já foi fechado: o estorno não pode mais ser feito", 409)
        })
        if (movement.type === "DEPOSIT" && target.amount.greaterThan((await getCashSummary(tx, register)).expectedCash)) {
            throw new HttpError("Não há dinheiro suficiente no caixa para este estorno", 409)
        }
    }

    await tx.$queryRaw`SELECT "id" FROM "FinancialEntry" WHERE "id" = ${entryId} FOR UPDATE`
    // deleteMany: se duas requisições tentarem estornar juntas, só uma encontra o pagamento
    const { count } = await tx.financialPayment.deleteMany({ where: { id: paymentId } })
    if (count === 0) throw new HttpError("Pagamento não encontrado", 404)
    if (movement) await tx.cashMovement.delete({ where: { id: movement.id } })

    const entry = await tx.financialEntry.update({
        where: { id: entryId },
        data: { paidAmount: { decrement: target.amount }, status: "OPEN", settledAt: null },
        include: financialEntryInclude,
    })
    await recordAudit(tx, ctx, {
        action: "FINANCIAL_PAYMENT_REVERSED",
        entity: "FinancialEntry",
        entityId: entryId,
        summary: `Estorno de ${formatCurrency(Number(target.amount))}: ${entry.description}`,
        details: { amount: Number(target.amount), method: target.method },
    })
    return entry
}
