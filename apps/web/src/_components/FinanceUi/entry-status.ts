import type { FinancialEntry } from "@vysesystem/types"
import { localDate } from "@/_lib/format"

// Situação exibida: "vencida" não é gravada, sai da data de hoje
export function entryStatus(entry: FinancialEntry): { label: string, className: string } {
    if (entry.status === "PAID") return { label: "Quitada", className: "text-green-500" }
    if (entry.status === "CANCELLED") return { label: "Cancelada", className: "text-[var(--sub-text)]" }
    if (entry.dueDate < localDate()) return { label: "Vencida", className: "text-red-400" }
    return { label: entry.paidAmount > 0 ? "Paga em parte" : "Em aberto", className: "text-yellow-500" }
}
