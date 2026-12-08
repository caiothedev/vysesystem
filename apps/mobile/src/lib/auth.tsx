import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { PublicUser } from "@vysesystem/types"
import { getMe, loginWithToken, logout, switchCompany } from "@vysesystem/api-client"
import { setUnauthorizedHandler } from "./api"
import { clearToken, getToken, loadToken, saveToken } from "./session"

type AuthState = {
    user: PublicUser | null
    // Enquanto lê o token salvo e confere a sessão no servidor
    isLoading: boolean
    // Havia sessão salva, mas o servidor não respondeu na abertura do app
    bootError: string | null
    retryBoot: () => void
    signIn: (username: string, password: string) => Promise<void>
    signOut: () => Promise<void>
    selectCompany: (companyId: string) => Promise<void>
    refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const queryClient = useQueryClient()
    const [user, setUser] = useState<PublicUser | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [bootError, setBootError] = useState<string | null>(null)
    const [bootAttempt, setBootAttempt] = useState(0)

    // Sai sem chamar o servidor: o token já não vale
    const dropSession = useCallback(async () => {
        await clearToken()
        setUser(null)
        setBootError(null)
        queryClient.clear()
    }, [queryClient])

    useEffect(() => {
        setUnauthorizedHandler(() => { void dropSession() })
        return () => setUnauthorizedHandler(null)
    }, [dropSession])

    useEffect(() => {
        let active = true
        setIsLoading(true)
        setBootError(null)
        ;(async () => {
            try {
                if (await loadToken()) {
                    const me = await getMe()
                    if (active) setUser(me)
                }
            } catch (error) {
                // Token recusado: o 401 já limpou a sessão e o login aparece. Sem conexão: oferece tentar de novo
                if (active && getToken()) setBootError((error as Error).message)
            } finally {
                if (active) setIsLoading(false)
            }
        })()
        return () => { active = false }
    }, [bootAttempt])

    const retryBoot = useCallback(() => setBootAttempt(attempt => attempt + 1), [])

    const signIn = useCallback(async (username: string, password: string) => {
        const session = await loginWithToken(username, password)
        await saveToken(session.token)
        queryClient.clear()
        setUser(session.user)
    }, [queryClient])

    const signOut = useCallback(async () => {
        try {
            // Invalida o token no servidor (e as sessões dos outros aparelhos, como no web)
            await logout()
        } catch {
            // Mesmo sem servidor, o app sai
        }
        await dropSession()
    }, [dropSession])

    const selectCompany = useCallback(async (companyId: string) => {
        setUser(await switchCompany(companyId))
        // Todos os dados mudam de empresa
        queryClient.removeQueries()
    }, [queryClient])

    const refresh = useCallback(async () => {
        setUser(await getMe())
    }, [])

    const value = useMemo(
        () => ({ user, isLoading, bootError, retryBoot, signIn, signOut, selectCompany, refresh }),
        [user, isLoading, bootError, retryBoot, signIn, signOut, selectCompany, refresh],
    )
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) throw new Error("useAuth precisa estar dentro do AuthProvider")
    return context
}

export function useActiveCompany() {
    const { user } = useAuth()
    return user?.companies.find(company => company.id === user.activeCompanyId) ?? null
}