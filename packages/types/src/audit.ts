export type AuditAction =
    | "SALE_CANCELLED"
    | "SALE_RETURNED"
    | "COMPANY_CREATED"
    | "STOCK_ADJUSTED"
    | "CLIENT_DELETED"
    | "PRODUCT_DELETED"
    | "EMPLOYEE_DELETED"
    | "SUPPLIER_DELETED"
    | "PURCHASE_CANCELLED"
    | "CASH_REGISTER_CLOSED"
    | "MEMBER_ADDED"
    | "MEMBER_ROLE_CHANGED"
    | "MEMBER_REMOVED"
    | "INVOICE_AUTHORIZED"
    | "INVOICE_CANCELLED"
    | "DISCOUNT_LIMIT_CHANGED"
    | "PRODUCTS_IMPORTED"
    | "OFFLINE_SALE_PRICE_CHANGED"
    | "FINANCIAL_ENTRY_CANCELLED"
    | "FINANCIAL_PAYMENT_RECORDED"
    | "FINANCIAL_PAYMENT_REVERSED"

export type AuditLogEntry = {
    id: string
    action: AuditAction
    entity: string
    entityId?: string
    summary: string
    details?: Record<string, unknown>
    userId?: string
    userName: string
    createdAt: string
}