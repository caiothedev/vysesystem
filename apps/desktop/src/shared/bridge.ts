import type { ApiRequestInit, ApiResponse } from "@vysesystem/api-client"

// Contrato entre o preload e a página: tudo o que o renderer pode pedir ao processo principal passa por aqui
export const API_REQUEST_CHANNEL = "api:request"
export const PRINT_CHANNEL = "print:page"

export type PrintResult = { ok: true } | { ok: false, reason: string }

export type VyseBridge = {
    api: {
        request: (path: string, init: ApiRequestInit) => Promise<ApiResponse>
    }
    print: () => Promise<PrintResult>
    platform: string
    versions: {
        app: string
        electron: string
    }
}