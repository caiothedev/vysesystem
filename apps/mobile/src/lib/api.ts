import { setTransport, type Transport } from "@vysesystem/api-client"
import { getToken } from "./session"

// Servidor cuja API o app consome. No celular, "localhost" é o próprio aparelho: use o IP da máquina na rede
// (ex.: EXPO_PUBLIC_API_URL=http://192.168.0.10:3000 no .env da raiz). Vazio usa a mesma origem (expo web)
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/+$/, "")

const TIMEOUT_MS = 15_000

// Chamado quando o servidor recusa o token (expirado, logout em outro aparelho, troca de senha)
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
    onUnauthorized = handler
}

const mobileTransport: Transport = async (path, init) => {
    const token = getToken()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
        const res = await fetch(`${API_URL}${path}`, {
            method: init.method,
            body: init.body,
            headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            // O app não usa cookies: a sessão vai só no cabeçalho
            credentials: "omit",
            signal: controller.signal,
        })
        const data = await res.json().catch(() => null)
        if (res.status === 401 && token) onUnauthorized?.()
        return { ok: res.ok, status: res.status, data }
    } catch {
        return { ok: false, status: 0, data: { message: `Não foi possível conectar ao servidor (${API_URL || "mesma origem"})` } }
    } finally {
        clearTimeout(timer)
    }
}

setTransport(mobileTransport)