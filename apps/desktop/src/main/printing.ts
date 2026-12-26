import { ipcMain, type IpcMainInvokeEvent } from "electron"
import { PRINT_CHANNEL, THERMAL_PRINTERS_CHANNEL, THERMAL_PRINT_CHANNEL, type PrintResult, type ThermalPrintersResult } from "../shared/bridge"

const UNAUTHORIZED = { ok: false, reason: "Origem não autorizada" } as const

function print(event: IpcMainInvokeEvent, options: Electron.WebContentsPrintOptions) {
    return new Promise<PrintResult>(resolve => {
        event.sender.print(options, (success, failureReason) => {
            resolve(success ? { ok: true } : { ok: false, reason: failureReason })
        })
    })
}

// Registra, uma única vez na abertura do app, a impressão comum (com a janela do sistema) e a térmica (silenciosa).
// Só a página do próprio app pode usar os canais
export function registerPrinting(isTrustedUrl: (url: string) => boolean) {
    const isTrusted = (event: IpcMainInvokeEvent) => Boolean(event.senderFrame && isTrustedUrl(event.senderFrame.url))

    ipcMain.handle(PRINT_CHANNEL, event => isTrusted(event) ? print(event, { silent: false, printBackground: false }) : UNAUTHORIZED)

    ipcMain.handle(THERMAL_PRINTERS_CHANNEL, async (event): Promise<ThermalPrintersResult> => {
        if (!isTrusted(event)) return UNAUTHORIZED
        try {
            const printers = await event.sender.getPrintersAsync()
            return { ok: true, printers: printers.map(printer => ({ name: printer.name, label: printer.displayName || printer.name })) }
        } catch (error) {
            return { ok: false, reason: (error as Error).message }
        }
    })

    // Sem nome, o cupom vai para a impressora padrão do sistema
    ipcMain.handle(THERMAL_PRINT_CHANNEL, (event, printerName: unknown) => {
        if (!isTrusted(event)) return UNAUTHORIZED
        return print(event, {
            silent: true,
            printBackground: false,
            ...(typeof printerName === "string" && printerName ? { deviceName: printerName } : {}),
        })
    })
}
