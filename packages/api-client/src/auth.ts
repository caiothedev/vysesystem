import { ActiveSession, PublicUser } from "@vysesystem/types"
import type { ChangePasswordInput, UpdateProfileInput } from "@vysesystem/schemas"
import { request } from "./http"

export function login(username: string, password: string) {
    return request<PublicUser>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
    })
}

export type TokenSession = { token: string, expiresAt: string, user: PublicUser }

// Login dos apps nativos: o token volta no corpo e vai nas próximas requisições em Authorization: Bearer
export function loginWithToken(username: string, password: string) {
    return request<TokenSession>("/api/auth/token", {
        method: "POST",
        body: JSON.stringify({ username, password }),
    })
}

export function logout() {
    return request<{ success: boolean }>("/api/auth/logout", { method: "POST" })
}

export function getMe() {
    return request<PublicUser>("/api/me")
}

export function updateProfile(data: UpdateProfileInput) {
    return request<PublicUser>("/api/me", {
        method: "PATCH",
        body: JSON.stringify(data),
    })
}

// Derruba as sessões dos outros dispositivos; este recebe um cookie novo e continua logado
export function changePassword(data: ChangePasswordInput) {
    return request<{ success: boolean, message: string }>("/api/me/password", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function deleteAccount(password: string) {
    return request<null>("/api/me", {
        method: "DELETE",
        body: JSON.stringify({ password }),
    })
}

export function getSessions() {
    return request<ActiveSession[]>("/api/me/sessions")
}

export function revokeSession(sessionId: string) {
    return request<{ success: boolean }>(`/api/me/sessions/${sessionId}`, { method: "DELETE" })
}

export function revokeOtherSessions() {
    return request<{ success: boolean }>("/api/me/sessions", { method: "DELETE" })
}