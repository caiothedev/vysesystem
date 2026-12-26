import { ipcMain, type IpcMainInvokeEvent } from "electron"
import type { ApiRequestInit } from "@vysesystem/api-client"
import { API_REQUEST_CHANNEL, OFFLINE_DISCARD_CHANNEL, OFFLINE_RETRY_CHANNEL, OFFLINE_STATE_CHANNEL } from "../shared/bridge"
import { validateRequest } from "./api"
import type { createOffline } from "./offline"

type Offline = ReturnType<typeof createOffline>

// Canais da API e da fila offline. Só a página do próprio app pode usá-los
export function registerApi(offline: Offline, isTrustedUrl: (url: string) => boolean) {
    const isTrusted = (event: IpcMainInvokeEvent) => Boolean(event.senderFrame && isTrustedUrl(event.senderFrame.url))

    ipcMain.handle(API_REQUEST_CHANNEL, (event, path: unknown, init: unknown) => {
        if (!isTrusted(event)) return { ok: false, status: 403, data: { message: "Origem não autorizada" } }
        try {
            validateRequest(path, init)
        } catch (error) {
            return { ok: false, status: 400, data: { message: (error as Error).message } }
        }
        return offline.handle(path as string, init as ApiRequestInit | undefined)
    })
    ipcMain.handle(OFFLINE_STATE_CHANNEL, event => isTrusted(event) ? offline.getState() : null)
    ipcMain.handle(OFFLINE_RETRY_CHANNEL, event => isTrusted(event) ? offline.retry() : undefined)
    ipcMain.handle(OFFLINE_DISCARD_CHANNEL, (event, id: unknown) => isTrusted(event) && typeof id === "string" && offline.discard(id))
}
