import { app, BrowserWindow, shell } from "electron"
import { join } from "node:path"
import { OFFLINE_CHANGED_CHANNEL } from "../shared/bridge"
import { apiRequest } from "./api"
import { registerApi } from "./ipc"
import { createOffline } from "./offline"
import { registerPrinting } from "./printing"
import { clearSession, getSessionToken, loadSession } from "./session"
import { fileStore } from "./store"
import { setupAutoUpdates } from "./updater"

// Modo quiosque para o caixa: abre em tela cheia sem bordas (ex.: `Vysesystem --kiosk`)
const KIOSK = process.argv.includes("--kiosk")

const OFFLINE_CHECK_INTERVAL_MS = 30_000

let mainWindow: BrowserWindow | null = null

function isAppUrl(url: string) {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    return devUrl ? url.startsWith(devUrl) : url.startsWith("file://")
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 1024,
        minHeight: 680,
        show: false,
        kiosk: KIOSK,
        autoHideMenuBar: true,
        backgroundColor: "#131313",
        title: "Vysesystem",
        icon: join(__dirname, "../../resources/icon.png"),
        webPreferences: {
            preload: join(__dirname, "../preload/index.js"),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            additionalArguments: [`--vyse-version=${app.getVersion()}`],
        },
    })

    mainWindow.once("ready-to-show", () => mainWindow?.show())
    mainWindow.on("closed", () => {
        mainWindow = null
    })

    // A janela só mostra o próprio app; links externos (https) abrem no navegador padrão
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith("https://")) shell.openExternal(url)
        return { action: "deny" }
    })
    mainWindow.webContents.on("will-navigate", (event, url) => {
        if (!isAppUrl(url)) event.preventDefault()
    })

    if (process.env.ELECTRON_RENDERER_URL) {
        mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
    } else {
        mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
    }
}

// Um único caixa aberto por máquina: abrir de novo só traz a janela existente para frente
if (!app.requestSingleInstanceLock()) {
    app.quit()
} else {
    app.on("second-instance", () => {
        if (!mainWindow) return
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.focus()
    })

    app.whenReady().then(() => {
        loadSession()

        const offline = createOffline({
            send: apiRequest,
            store: fileStore,
            hasSession: () => getSessionToken() !== null,
            endSession: clearSession,
            onChange: state => mainWindow?.webContents.send(OFFLINE_CHANGED_CHANNEL, state),
        })
        registerApi(offline, isAppUrl)
        registerPrinting(isAppUrl)
        // Vendas que ficaram de uma abertura anterior, inclusive as recusadas
        void offline.retry()
        setInterval(() => void offline.tick(), OFFLINE_CHECK_INTERVAL_MS)

        createWindow()
        setupAutoUpdates()

        app.on("activate", () => {
            if (BrowserWindow.getAllWindows().length === 0) createWindow()
        })
    })

    app.on("window-all-closed", () => {
        if (process.platform !== "darwin") app.quit()
    })
}