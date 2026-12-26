import type { Invoice } from "./invoices"

export type Sale = {
    id: string
    number?: number
    subtotal: number
    discount?: number
    total: number
    paymentMethod: PaymentMethod
    payments: SalePayment[]
    change: number
    refundedTotal: number
    returns: SaleReturn[]
    cashierId: string
    cashierName?: string
    customerId?: string
    customerName?: string
    cashRegisterId?: string
    items: SaleItem[]
    status: SaleStatus
    // Vencimento do fiado: "2026-12-31"
    creditDueDate?: string
    // Feita sem conexão no app desktop e enviada depois
    offline?: boolean
    createdAt: Date
    invoice?: Invoice
}

export type SaleItem = {
    id?: string
    productId: string
    productName: string
    unit?: string
    quantity: number
    unitPrice: number
    total: number
    returnedQuantity?: number
}

export type SalePayment = {
    method: PaymentMethod
    amount: number
}

export type SaleReturnItem = {
    saleItemId?: string
    productName: string
    quantity: number
    unitPrice: number
    total: number
}

export type SaleReturn = {
    id: string
    amount: number
    refundMethod: PaymentMethod
    reason: string
    userName: string
    cashRegisterId?: string
    createdAt: string
    items: SaleReturnItem[]
}

export type SaleStatus = 
    | "PENDING"
    | "COMPLETED"
    | "CANCELLED"

export type PaymentMethod =
    | "MONEY"
    | "PIX"
    | "CREDIT_CARD"
    | "DEBIT_CARD"
    | "DIGITAL_WALLETS"
    // Fiado
    | "STORE_CREDIT"