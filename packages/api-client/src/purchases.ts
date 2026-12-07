import { ListParams, Paginated, Purchase, PurchaseStatus } from "@vysesystem/types"
import type { CreatePurchaseInput } from "@vysesystem/schemas"
import { request } from "./http"
import { toQuery } from "./query"

export type PurchaseListParams = ListParams & {
    supplierId?: string
    status?: PurchaseStatus
    from?: Date
    to?: Date
}

export function getPurchases(params: PurchaseListParams = {}) {
    return request<Paginated<Purchase>>(`/api/purchases${toQuery(params)}`)
}

export function getPurchase(id: string) {
    return request<Purchase>(`/api/purchases/${id}`)
}

// Registra a entrada de mercadoria: soma ao estoque e (por padrão) atualiza o custo dos produtos
export function createPurchase(data: CreatePurchaseInput) {
    return request<Purchase>("/api/purchases", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function cancelPurchase(id: string) {
    return request<Purchase>(`/api/purchases/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED" }),
    })
}