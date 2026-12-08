import type { PaymentMethod } from "./sales"

export type CashRegisterStatus = "OPEN" | "CLOSED"
export type CashMovementType = "WITHDRAWAL" | "DEPOSIT"

export type CashMovement = {
    id: string
    type: CashMovementType
    amount: number
    reason: string
    userName: string
    createdAt: string
}

// Totais do caixa; expectedCash = abertura + suprimentos - sangrias + vendas em dinheiro
export type CashRegisterSummary = {
    salesCount: number
    salesTotal: number
    salesByPaymentMethod: Partial<Record<PaymentMethod, number>>
    refundsCount: number
    refundsTotal: number
    refundsByPaymentMethod: Partial<Record<PaymentMethod, number>>
    deposits: number
    withdrawals: number
    expectedCash: number
}

export type CashRegister = {
    id: string
    number: number
    status: CashRegisterStatus
    openedById?: string
    openedByName: string
    openingAmount: number
    openedAt: string
    closedByName?: string
    closedAt?: string
    expectedAmount?: number
    closingAmount?: number
    difference?: number
    notes?: string
}

export type CashRegisterDetails = CashRegister & {
    summary: CashRegisterSummary
    movements: CashMovement[]
}