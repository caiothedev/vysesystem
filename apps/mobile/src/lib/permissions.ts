import type { MemberRole } from "@vysesystem/types"

// Recorte de apps/web/src/_lib/permissions.ts com o que o app usa para esconder telas. A API confere de novo
const REPORTS: readonly MemberRole[] = ["OWNER", "MANAGER"]

export function canSeeReports(role: MemberRole | null | undefined) {
    return role ? REPORTS.includes(role) : false
}

// CASHIER e acima emitem NFC-e (invoices.emit)
export function canEmitInvoice(role: MemberRole | null | undefined) {
    return Boolean(role)
}