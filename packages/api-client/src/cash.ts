import { CashMovement, CashRegister, CashRegisterDetails, CashRegisterStatus, ListParams, Paginated } from "@vysesystem/types"
import type { CashMovementInput, CloseCashRegisterInput, OpenCashRegisterInput } from "@vysesystem/schemas"
import { request } from "./http"
import { toQuery } from "./query"

export type CashRegisterListParams = ListParams & {
    status?: CashRegisterStatus
    from?: Date
    to?: Date
}

export function getCashRegisters(params: CashRegisterListParams = {}) {
    return request<Paginated<CashRegister>>(`/api/cash-registers${toQuery(params)}`)
}

// Caixa aberto do usuário logado, ou null
export function getCurrentCashRegister() {
    return request<CashRegisterDetails | null>("/api/cash-registers/current")
}

export function getCashRegister(id: string) {
    return request<CashRegisterDetails>(`/api/cash-registers/${id}`)
}

export function openCashRegister(data: OpenCashRegisterInput) {
    return request<CashRegisterDetails>("/api/cash-registers", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

// Sangria (WITHDRAWAL) ou suprimento (DEPOSIT)
export function addCashMovement(id: string, data: CashMovementInput) {
    return request<CashMovement>(`/api/cash-registers/${id}/movements`, {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function closeCashRegister(id: string, data: CloseCashRegisterInput) {
    return request<CashRegisterDetails>(`/api/cash-registers/${id}/close`, {
        method: "POST",
        body: JSON.stringify(data),
    })
}