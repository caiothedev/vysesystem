import { ClientCredit, FinancialEntry, FinancialEntryType, FinancialSummary, ListParams, Paginated, ProfitReport } from "@vysesystem/types"
import type { CreateFinancialEntryInput, FinancialPaymentInput, UpdateFinancialEntryInput } from "@vysesystem/schemas"
import { request } from "./http"
import { toQuery } from "./query"

// OVERDUE não é um status gravado: são as contas abertas com vencimento antes de today
export type FinancialEntryFilter = "OPEN" | "OVERDUE" | "PAID" | "CANCELLED"

export type FinancialEntryListParams = ListParams & {
    type: FinancialEntryType
    status?: FinancialEntryFilter
    clientId?: string
    // Data de hoje no fuso de quem consulta ("2026-12-25")
    today?: string
}

export function getFinancialEntries(params: FinancialEntryListParams) {
    return request<Paginated<FinancialEntry>>(`/api/finance/entries${toQuery(params)}`)
}

// Com parcelas, devolve uma conta por parcela
export function createFinancialEntry(data: CreateFinancialEntryInput) {
    return request<FinancialEntry[]>("/api/finance/entries", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function updateFinancialEntry(id: string, data: UpdateFinancialEntryInput) {
    return request<FinancialEntry>(`/api/finance/entries/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    })
}

export function payFinancialEntry(id: string, data: FinancialPaymentInput) {
    return request<FinancialEntry>(`/api/finance/entries/${id}/payments`, {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function reverseFinancialPayment(id: string, paymentId: string) {
    return request<FinancialEntry>(`/api/finance/entries/${id}/payments/${paymentId}`, { method: "DELETE" })
}

export function getFinancialSummary(today: string) {
    return request<FinancialSummary>(`/api/finance/summary${toQuery({ today })}`)
}

export function getProfitReport(params: { month: string, timeZone: string }) {
    return request<ProfitReport>(`/api/finance/profit${toQuery(params)}`)
}

export function getClientCredit(clientId: string, today: string) {
    return request<ClientCredit>(`/api/clients/${clientId}/credit${toQuery({ today })}`)
}
