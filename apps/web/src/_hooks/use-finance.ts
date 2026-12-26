import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import type { FinancialPaymentInput, UpdateFinancialEntryInput } from "@/_lib/schemas"
import { localDate } from "@/_lib/format"
import {
    createFinancialEntry,
    getClientCredit,
    getFinancialEntries,
    getFinancialSummary,
    getProfitReport,
    payFinancialEntry,
    reverseFinancialPayment,
    updateFinancialEntry,
    type FinancialEntryListParams,
} from "@vysesystem/api-client"

export const financeQueryKey = ["finance"] as const

export function useFinancialEntries(params: FinancialEntryListParams, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...financeQueryKey, "entries", params],
        queryFn: () => getFinancialEntries(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}

export function useFinancialSummary(options: { enabled?: boolean } = {}) {
    const today = localDate()
    return useQuery({
        queryKey: [...financeQueryKey, "summary", today],
        queryFn: () => getFinancialSummary(today),
        ...options,
    })
}

export function useProfitReport(params: { month: string, timeZone: string }, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...financeQueryKey, "profit", params],
        queryFn: () => getProfitReport(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}

// Quanto o cliente deve de fiado e quanto ainda pode comprar
export function useClientCredit(clientId: string | undefined) {
    const today = localDate()
    return useQuery({
        queryKey: [...financeQueryKey, "credit", clientId, today],
        queryFn: () => getClientCredit(clientId!, today),
        enabled: Boolean(clientId),
    })
}

// Pagamentos em dinheiro também mexem no caixa aberto
function useInvalidateFinance() {
    const queryClient = useQueryClient()
    return () => Promise.all([
        queryClient.invalidateQueries({ queryKey: financeQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["cash-registers"] }),
    ])
}

export function useCreateFinancialEntry() {
    const invalidate = useInvalidateFinance()

    return useMutation({
        mutationFn: createFinancialEntry,
        onSuccess: (entries) => {
            toast.success(entries.length === 1 ? "Conta registrada" : `${entries.length} parcelas registradas`)
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useUpdateFinancialEntry() {
    const invalidate = useInvalidateFinance()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: UpdateFinancialEntryInput }) => updateFinancialEntry(id, data),
        onSuccess: (entry) => {
            toast.success(entry.status === "CANCELLED" ? "Conta cancelada" : "Conta atualizada")
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}

export function usePayFinancialEntry() {
    const invalidate = useInvalidateFinance()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: FinancialPaymentInput }) => payFinancialEntry(id, data),
        onSuccess: (entry) => {
            toast.success(entry.status === "PAID" ? "Conta quitada" : "Pagamento parcial registrado")
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useReverseFinancialPayment() {
    const invalidate = useInvalidateFinance()

    return useMutation({
        mutationFn: ({ id, paymentId }: { id: string, paymentId: string }) => reverseFinancialPayment(id, paymentId),
        onSuccess: () => {
            toast.success("Pagamento estornado")
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}
