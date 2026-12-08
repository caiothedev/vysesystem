import type { Invoice } from "@vysesystem/types"
import type { CancelInvoiceInput } from "@vysesystem/schemas"
import { request } from "./http"

// NFC-e da venda, ou null
export function getInvoice(saleId: string) {
    return request<Invoice | null>(`/api/sales/${saleId}/invoice`)
}

// Emite a NFC-e; a nota volta autorizada, rejeitada (com o motivo em message) ou em processamento
export function emitInvoice(saleId: string) {
    return request<Invoice>(`/api/sales/${saleId}/invoice`, { method: "POST" })
}

export function syncInvoice(saleId: string) {
    return request<Invoice>(`/api/sales/${saleId}/invoice/sync`, { method: "POST" })
}

export function cancelInvoice(saleId: string, data: CancelInvoiceInput) {
    return request<Invoice>(`/api/sales/${saleId}/invoice/cancel`, {
        method: "POST",
        body: JSON.stringify(data),
    })
}