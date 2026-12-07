import { AuditAction, AuditLogEntry, ListParams, Paginated, StockMovement, StockMovementType } from "@vysesystem/types"
import { request } from "./http"
import { toQuery } from "./query"

export type StockMovementListParams = ListParams & {
    productId?: string
    type?: StockMovementType
    from?: Date
    to?: Date
}

export function getStockMovements(params: StockMovementListParams = {}) {
    return request<Paginated<StockMovement>>(`/api/stock-movements${toQuery(params)}`)
}

export type AuditLogListParams = ListParams & {
    action?: AuditAction
    entity?: string
    entityId?: string
    from?: Date
    to?: Date
}

export function getAuditLogs(params: AuditLogListParams = {}) {
    return request<Paginated<AuditLogEntry>>(`/api/audit-logs${toQuery(params)}`)
}