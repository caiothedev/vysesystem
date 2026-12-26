import { contextBridge, ipcRenderer } from "electron"
import {
    API_REQUEST_CHANNEL,
    OFFLINE_CHANGED_CHANNEL,
    OFFLINE_DISCARD_CHANNEL,
    OFFLINE_RETRY_CHANNEL,
    OFFLINE_STATE_CHANNEL,
    PRINT_CHANNEL,
    THERMAL_PRINTERS_CHANNEL,
    THERMAL_PRINT_CHANNEL,
    type OfflineState,
    type VyseBridge,
} from "../shared/bridge"

// A versão do app vem do processo principal via additionalArguments (o preload em sandbox não lê o package.json)
const appVersion = process.argv.find(arg => arg.startsWith("--vyse-version="))?.split("=")[1] ?? ""

// O preload roda em sandbox: expõe só funções pontuais, nunca o ipcRenderer inteiro
const bridge: VyseBridge = {
    api: {
        request: (path, init) => ipcRenderer.invoke(API_REQUEST_CHANNEL, path, init),
    },
    print: () => ipcRenderer.invoke(PRINT_CHANNEL),
    thermal: {
        listPrinters: () => ipcRenderer.invoke(THERMAL_PRINTERS_CHANNEL),
        print: printerName => ipcRenderer.invoke(THERMAL_PRINT_CHANNEL, printerName),
    },
    offline: {
        getState: () => ipcRenderer.invoke(OFFLINE_STATE_CHANNEL),
        onChange: listener => {
            const handler = (_event: unknown, state: OfflineState) => listener(state)
            ipcRenderer.on(OFFLINE_CHANGED_CHANNEL, handler)
            return () => ipcRenderer.removeListener(OFFLINE_CHANGED_CHANNEL, handler)
        },
        retry: () => ipcRenderer.invoke(OFFLINE_RETRY_CHANNEL),
        discard: id => ipcRenderer.invoke(OFFLINE_DISCARD_CHANNEL, id),
    },
    platform: process.platform,
    versions: {
        app: appVersion,
        electron: process.versions.electron,
    },
}

contextBridge.exposeInMainWorld("vyse", bridge)