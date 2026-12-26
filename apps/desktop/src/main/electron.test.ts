import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PRINT_CHANNEL, THERMAL_PRINTERS_CHANNEL, THERMAL_PRINT_CHANNEL } from "../shared/bridge"

type Handler = (event: unknown, ...args: unknown[]) => unknown

// Electron de mentira: pasta temporária, "criptografia" reversível e canais de IPC num mapa
const electron = vi.hoisted(() => ({ userData: "", encryption: true, handlers: new Map<string, unknown>() }))

vi.mock("electron", () => ({
    app: { getPath: () => electron.userData, getVersion: () => "9.9.9" },
    safeStorage: {
        isEncryptionAvailable: () => electron.encryption,
        encryptString: (text: string) => Buffer.from(`v10${Buffer.from(text).toString("base64")}`),
        decryptString: (bytes: Buffer) => {
            const text = bytes.toString()
            if (!text.startsWith("v10")) throw new Error("não é deste computador")
            return Buffer.from(text.slice(3), "base64").toString()
        },
    },
    ipcMain: {
        // Como o de verdade: registrar o mesmo canal duas vezes é erro
        handle: (channel: string, handler: unknown) => {
            if (electron.handlers.has(channel)) throw new Error(`Attempted to register a second handler for '${channel}'`)
            electron.handlers.set(channel, handler)
        },
    },
}))

const { apiRequest } = await import("./api")
const session = await import("./session")
const { fileStore } = await import("./store")
const { registerPrinting } = await import("./printing")

beforeEach(() => {
    electron.userData = mkdtempSync(join(tmpdir(), "vyse-desktop-"))
    electron.encryption = true
    electron.handlers.clear()
    session.clearSession()
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    rmSync(electron.userData, { recursive: true, force: true })
})

describe("requisições à API", () => {
    function stubFetch(response: Response | Error) {
        const fetchMock = vi.fn(async (_url: URL, _init: RequestInit) => {
            if (response instanceof Error) throw response
            return response
        })
        vi.stubGlobal("fetch", fetchMock)
        return fetchMock
    }

    it("envia a sessão guardada e devolve o corpo", async () => {
        session.setSessionToken("token-1")
        const fetchMock = stubFetch(Response.json({ id: "u1" }))
        expect(await apiRequest("/api/me", {})).toEqual({ ok: true, status: 200, data: { id: "u1" } })
        const [url, init] = fetchMock.mock.calls[0]
        expect(url.pathname).toBe("/api/me")
        expect(init.headers).toMatchObject({ Cookie: "auth-token=token-1" })
    })

    it("aceita busca com espaço e acento", async () => {
        const fetchMock = stubFetch(Response.json({}))
        await apiRequest(`/api/products?${new URLSearchParams({ q: "pão francês" })}`, {})
        expect(fetchMock.mock.calls[0][0].searchParams.get("q")).toBe("pão francês")
    })

    it.each([
        ["outro site", "https://exemplo.com/api/me", {}],
        ["caminho relativo", "//exemplo.com/api/me", {}],
        ["fora da API", "/dashboard", {}],
        ["subir de pasta", "/api/../admin", {}],
        ["método estranho", "/api/me", { method: "TRACE" }],
        ["corpo enorme", "/api/sales", { method: "POST", body: "x".repeat(1024 * 1024 + 1) }],
        ["corpo que não é texto", "/api/sales", { method: "POST", body: {} }],
    ])("recusa %s sem tocar na rede", async (_label, path, init) => {
        const fetchMock = stubFetch(Response.json({}))
        expect((await apiRequest(path, init)).status).toBe(400)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it("sem servidor, responde status 0 em vez de lançar", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        stubFetch(new TypeError("fetch failed"))
        expect(await apiRequest("/api/me", {})).toMatchObject({ ok: false, status: 0 })
    })

    it("guarda o cookie novo e o apaga quando o servidor o expira", async () => {
        stubFetch(new Response("{}", { headers: { "Set-Cookie": "auth-token=novo; Path=/; HttpOnly" } }))
        await apiRequest("/api/me", {})
        expect(session.getSessionToken()).toBe("novo")
        stubFetch(new Response("{}", { headers: { "Set-Cookie": "auth-token=; Max-Age=0; Path=/" } }))
        await apiRequest("/api/auth/logout", { method: "POST" })
        expect(session.getSessionToken()).toBeNull()
    })
})

describe("sessão", () => {
    it("volta ao abrir o app e fica criptografada no disco", () => {
        session.setSessionToken("segredo")
        expect(readFileSync(join(electron.userData, "session.bin")).toString()).not.toContain("segredo")
        session.loadSession()
        expect(session.getSessionToken()).toBe("segredo")
    })

    it("sem criptografia no sistema, não grava o token", () => {
        electron.encryption = false
        session.setSessionToken("segredo")
        expect(readdirSync(electron.userData)).toEqual([])
        expect(session.getSessionToken()).toBe("segredo")
    })

    it("arquivo de outra máquina deixa o app deslogado", () => {
        writeFileSync(join(electron.userData, "session.bin"), "lixo")
        session.loadSession()
        expect(session.getSessionToken()).toBeNull()
        expect(readdirSync(electron.userData)).toEqual([])
    })

    it("ignora outros cookies", () => {
        session.applySetCookies(["tema=escuro; Path=/"])
        expect(session.getSessionToken()).toBeNull()
    })
})

describe("arquivos do modo offline", () => {
    // O Chromium grava a chave da criptografia do Windows neste arquivo
    const saveKey = () => writeFileSync(join(electron.userData, "Local State"), JSON.stringify({ os_crypt: { encrypted_key: "chave" } }))
    const dataFiles = () => readdirSync(electron.userData).filter(file => file !== "Local State")
    beforeEach(saveKey)

    it.each([true, false])("grava e lê de volta (criptografia: %s)", (encryption) => {
        electron.encryption = encryption
        fileStore.write("fila", { sales: [{ id: "ação" }] })
        expect(fileStore.read("fila")).toEqual({ sales: [{ id: "ação" }] })
        expect(dataFiles()).toEqual(["fila.bin"])
        fileStore.remove("fila")
        expect(fileStore.read("fila")).toBeNull()
    })

    it.runIf(process.platform === "win32")("antes de o Windows ter a chave no disco, grava em texto e criptografa depois", () => {
        vi.useFakeTimers()
        try {
            rmSync(join(electron.userData, "Local State"))
            fileStore.write("fila", { sales: [{ id: "venda-1" }] })
            const onDisk = () => readFileSync(join(electron.userData, "fila.bin"), "utf8")
            expect(onDisk()).toContain("venda-1")
            expect(fileStore.read("fila")).toEqual({ sales: [{ id: "venda-1" }] })

            // Como se o app tivesse fechado e reaberto agora: a leitura também agenda a criptografia
            vi.clearAllTimers()
            fileStore.read("fila")
            saveKey()
            vi.advanceTimersByTime(15_000)
            expect(onDisk()).toMatch(/^v10/)
            expect(fileStore.read("fila")).toEqual({ sales: [{ id: "venda-1" }] })
        } finally {
            vi.useRealTimers()
        }
    })

    it("não apaga um arquivo ilegível: guarda uma cópia", () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        writeFileSync(join(electron.userData, "fila.bin"), "lixo")
        expect(fileStore.read("fila")).toBeNull()
        expect(dataFiles()).toEqual([expect.stringMatching(/^fila\.bin\.\d+\.corrompido$/)])
    })
})

describe("impressão", () => {
    const print = vi.fn((_options: object, done: (success: boolean, reason: string) => void) => done(true, ""))
    const getPrintersAsync = vi.fn(async () => [{ name: "EPSON-TM20", displayName: "Epson TM-T20" }, { name: "PDF", displayName: "" }])
    const event = (url = "app://ok") => ({ senderFrame: { url }, sender: { print, getPrintersAsync } })
    const call = (channel: string, ...args: unknown[]) => (electron.handlers.get(channel) as Handler)(...args as [unknown])

    beforeEach(() => {
        print.mockClear()
        registerPrinting(url => url === "app://ok")
    })

    it("lista as impressoras logo ao abrir, antes de qualquer impressão", async () => {
        expect(await call(THERMAL_PRINTERS_CHANNEL, event())).toEqual({
            ok: true,
            printers: [{ name: "EPSON-TM20", label: "Epson TM-T20" }, { name: "PDF", label: "PDF" }],
        })
    })

    it("imprime várias vezes seguidas, comum e térmica", async () => {
        expect(await call(PRINT_CHANNEL, event())).toEqual({ ok: true })
        expect(await call(PRINT_CHANNEL, event())).toEqual({ ok: true })
        expect(await call(THERMAL_PRINT_CHANNEL, event(), "EPSON-TM20")).toEqual({ ok: true })
        expect(await call(THERMAL_PRINT_CHANNEL, event(), undefined)).toEqual({ ok: true })
        expect(print.mock.calls.map(([options]) => options)).toEqual([
            { silent: false, printBackground: false },
            { silent: false, printBackground: false },
            { silent: true, printBackground: false, deviceName: "EPSON-TM20" },
            { silent: true, printBackground: false },
        ])
    })

    it("devolve o motivo quando a impressão falha", async () => {
        print.mockImplementationOnce((_options, done) => done(false, "Invalid deviceName provided"))
        expect(await call(THERMAL_PRINT_CHANNEL, event(), "x")).toEqual({ ok: false, reason: "Invalid deviceName provided" })
    })

    it.each([PRINT_CHANNEL, THERMAL_PRINTERS_CHANNEL, THERMAL_PRINT_CHANNEL])("recusa %s de outra origem", async (channel) => {
        expect(await call(channel, event("https://exemplo.com"))).toMatchObject({ ok: false })
        expect(print).not.toHaveBeenCalled()
    })
})
