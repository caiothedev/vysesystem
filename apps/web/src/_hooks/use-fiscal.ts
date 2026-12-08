import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { FiscalReportParams } from "@vysesystem/types"
import { getFiscalReport } from "@vysesystem/api-client"
import { salesQueryKey } from "@/_hooks/use-sales"

// Fica sob a chave das vendas: vender, cancelar ou devolver invalida "sales" e a apuração recarrega
export const fiscalQueryKey = [...salesQueryKey, "fiscal"] as const

// Fuso do navegador, que é onde o caixa está
export function browserTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo"
}

// Mês corrente no fuso do navegador: "2026-12"
export function currentMonth(now = new Date()): string {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function shiftMonth(month: string, delta: number): string {
    const [year, monthIndex] = month.split("-").map(Number)
    const total = year * 12 + (monthIndex - 1) + delta
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`
}

export function useFiscalReport(params: FiscalReportParams, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...fiscalQueryKey, params],
        queryFn: () => getFiscalReport(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}