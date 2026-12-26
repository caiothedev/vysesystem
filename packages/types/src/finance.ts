import type { PaymentMethod } from "./sales"

export type FinancialEntryType = "PAYABLE" | "RECEIVABLE"
export type FinancialEntryStatus = "OPEN" | "PAID" | "CANCELLED"

export type FinancialPayment = {
    id: string
    amount: number
    method: PaymentMethod
    // true quando o dinheiro passou pela gaveta de um caixa
    fromCashRegister: boolean
    userName: string
    paidAt: string
}

// Conta a pagar ou a receber. Com saleId é o fiado de uma venda; com purchaseId, uma compra a prazo
export type FinancialEntry = {
    id: string
    type: FinancialEntryType
    status: FinancialEntryStatus
    description: string
    category: string
    amount: number
    paidAmount: number
    // amount - paidAmount (0 quando cancelada)
    remaining: number
    // "2026-12-31"
    dueDate: string
    installment: number
    installments: number
    clientId?: string
    supplierId?: string
    partyName?: string
    saleId?: string
    purchaseId?: string
    userName: string
    settledAt?: string
    createdAt: string
    payments: FinancialPayment[]
}

export type FinancialTotals = { amount: number, count: number }

export type FinancialSideSummary = {
    open: FinancialTotals
    overdue: FinancialTotals
    // Vence de hoje até daqui a 7 dias
    dueSoon: FinancialTotals
}

export type FinancialSummary = {
    payable: FinancialSideSummary
    receivable: FinancialSideSummary
}

// Situação do fiado de um cliente
export type ClientCredit = {
    clientId: string
    openAmount: number
    overdueAmount: number
    // undefined = sem limite
    limit?: number
    available?: number
}

// Resultado de um mês. Vendas pela data da venda, devoluções pela data da devolução e contas pelo vencimento
export type ProfitMonth = {
    month: string
    netRevenue: number
    // Custo dos itens vendidos menos o dos devolvidos
    costOfGoods: number
    grossProfit: number
    // Contas a receber que não vêm de vendas
    otherIncome: number
    // Contas a pagar que não vêm de compras de mercadoria (o custo delas já está em costOfGoods)
    expenses: number
    netProfit: number
    // Itens vendidos sem custo registrado: o lucro do mês está superestimado
    itemsWithoutCost: number
}

export type ProductProfit = {
    id: string
    name: string
    quantity: number
    revenue: number
    cost: number
    profit: number
}

export type ProfitReport = {
    month: string
    timeZone: string
    current: ProfitMonth
    months: ProfitMonth[]
    topProducts: ProductProfit[]
    expensesByCategory: { category: string, amount: number }[]
}
