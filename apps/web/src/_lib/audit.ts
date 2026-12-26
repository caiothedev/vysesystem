import "server-only"
import type { AuditAction, AuditLogEntry } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"

export const AUDIT_ACTIONS: readonly AuditAction[] = [
    "SALE_CANCELLED",
    "SALE_RETURNED",
    "COMPANY_CREATED",
    "STOCK_ADJUSTED",
    "CLIENT_DELETED",
    "PRODUCT_DELETED",
    "EMPLOYEE_DELETED",
    "SUPPLIER_DELETED",
    "PURCHASE_CANCELLED",
    "CASH_REGISTER_CLOSED",
    "MEMBER_ADDED",
    "MEMBER_ROLE_CHANGED",
    "MEMBER_REMOVED",
    "INVOICE_AUTHORIZED",
    "INVOICE_CANCELLED",
    "DISCOUNT_LIMIT_CHANGED",
    "PRODUCTS_IMPORTED",
    "OFFLINE_SALE_PRICE_CHANGED",
    "FINANCIAL_ENTRY_CANCELLED",
    "FINANCIAL_PAYMENT_RECORDED",
    "FINANCIAL_PAYMENT_REVERSED",
]

type AuditInput = {
    action: AuditAction
    entity: string
    entityId?: string
    // Frase legível para a lista ("Venda #12 cancelada")
    summary: string
    details?: Prisma.InputJsonObject
}

// Grava na mesma transação da ação: se a ação falhar, o registro não fica; se o registro falhar, a ação é desfeita
export function recordAudit(tx: Prisma.TransactionClient, ctx: AccessContext, input: AuditInput) {
    return tx.auditLog.create({
        data: {
            companyId: ctx.companyId,
            userId: ctx.userId,
            userName: ctx.userName,
            ...input,
        },
    })
}

export function toAuditLogEntry(log: Prisma.AuditLogModel): AuditLogEntry {
    return {
        id: log.id,
        action: log.action as AuditAction,
        entity: log.entity,
        entityId: log.entityId ?? undefined,
        summary: log.summary,
        details: (log.details as Record<string, unknown> | null) ?? undefined,
        userId: log.userId ?? undefined,
        userName: log.userName,
        createdAt: log.createdAt.toISOString(),
    }
}