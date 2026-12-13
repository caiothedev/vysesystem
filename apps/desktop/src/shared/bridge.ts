import type { ApiRequestInit, ApiResponse } from "@vysesystem/api-client"

// Contrato entre o preload e a página: tudo o que o renderer pode pedir ao processo principal passa por aqui
export const API_REQUEST_CHANNEL = "api:request"
export const PRINT_CHANNEL = "print:page"
export const THERMAL_PRINTERS_CHANNEL = "thermal:printers"
export const THERMAL_PRINT_CHANNEL = "thermal:print"

export type PrintResult = { ok: true } | { ok: false, reason: string }
export type ThermalPrinter = { name: string, isDefault: boolean }

export type VyseBridge = {
    api: {
        request: (path: string, init: ApiRequestInit) => Promise<ApiResponse>
    }
    print: () => Promise<PrintResult>
    thermal: {
        listPrinters: () => Promise<{ ok: true, printers: ThermalPrinter[] } | { ok: false, reason: string }>
        print: (printerName?: string) => Promise<PrintResult>
    }
    platform: string
    versions: {
        app: string
        electron: string
    }
}