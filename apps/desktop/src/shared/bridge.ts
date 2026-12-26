import type { ApiRequestInit, ApiResponse } from "@vysesystem/api-client"
import type { Sale } from "@vysesystem/types"

// Contrato entre o preload e a página: tudo o que o renderer pode pedir ao processo principal passa por aqui
export const API_REQUEST_CHANNEL = "api:request"
export const PRINT_CHANNEL = "print:page"
export const THERMAL_PRINTERS_CHANNEL = "thermal:printers"
export const THERMAL_PRINT_CHANNEL = "thermal:print"
export const OFFLINE_STATE_CHANNEL = "offline:state"
export const OFFLINE_CHANGED_CHANNEL = "offline:changed"
export const OFFLINE_RETRY_CHANNEL = "offline:retry"
export const OFFLINE_DISCARD_CHANNEL = "offline:discard"

export type PrintResult = { ok: true } | { ok: false, reason: string }
export type ThermalPrinter = { name: string, label: string }
export type ThermalPrintersResult = { ok: true, printers: ThermalPrinter[] } | { ok: false, reason: string }

// Venda feita sem conexão, guardada neste computador até ser enviada
export type PendingSale = {
    id: string
    createdAt: string
    total: number
    description: string
    // Motivo da recusa do servidor
    error?: string
    // Quem precisa entrar para a venda ser enviada, quando não é o usuário atual
    waitingFor?: string
}

// Venda offline que o servidor aceitou: id é o provisório e sale traz o número definitivo
export type SyncedSale = { id: string, sale: Sale }

export type OfflineState = {
    // Se a última requisição chegou ao servidor
    online: boolean
    // Quando o catálogo usado sem conexão foi baixado
    catalogSyncedAt?: string
    sales: PendingSale[]
    synced: SyncedSale[]
}

export type VyseBridge = {
    api: {
        request: (path: string, init: ApiRequestInit) => Promise<ApiResponse>
    }
    print: () => Promise<PrintResult>
    thermal: {
        listPrinters: () => Promise<ThermalPrintersResult>
        print: (printerName?: string) => Promise<PrintResult>
    }
    offline: {
        getState: () => Promise<OfflineState>
        // Devolve a função que cancela a inscrição
        onChange: (listener: (state: OfflineState) => void) => () => void
        // Reenvia todas as vendas guardadas, inclusive as recusadas
        retry: () => Promise<void>
        discard: (id: string) => Promise<boolean>
    }
    platform: string
    versions: {
        app: string
        electron: string
    }
}