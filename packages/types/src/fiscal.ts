import type { PaymentMethod } from "./sales"

// Totais de um mês para a apuração. Vendas entram pela data da venda; devoluções, pela data em que
// foram feitas (uma devolução em janeiro de uma venda de dezembro reduz a receita de janeiro)
export type FiscalMonth = {
    // "2026-12"
    month: string
    salesCount: number
    // Soma dos itens antes do desconto
    grossRevenue: number
    discounts: number
    // Valor das vendas concluídas (bruto - descontos)
    salesTotal: number
    returns: number
    returnsCount: number
    // salesTotal - returns
    netRevenue: number
    cancelledCount: number
    cancelledTotal: number
    // Entradas de mercadoria recebidas (as canceladas não contam)
    purchasesTotal: number
    purchasesCount: number
}

export type FiscalMethodTotal = {
    method: PaymentMethod
    amount: number
    count: number
}

export type FiscalReport = {
    month: string
    timeZone: string
    current: FiscalMonth
    // Os 12 meses que terminam no mês escolhido, do mais antigo ao mais recente
    months: FiscalMonth[]
    // Receita líquida de janeiro até o mês escolhido
    yearToDate: number
    // Receita líquida dos 12 meses da lista
    last12Months: number
    averageTicket: number
    // Valor recebido em cada forma nas vendas concluídas do mês (sem o troco)
    payments: FiscalMethodTotal[]
    // Valor devolvido em cada forma nas devoluções do mês
    refunds: FiscalMethodTotal[]
}

export type FiscalReportParams = {
    month: string
    timeZone: string
}

export type FiscalExportKind = "sales" | "returns"