"use client"

import { useAuth } from "@/_contexts/AuthContext"
import { can, type Permission } from "@/_lib/permissions"

// Se o papel do usuário na empresa ativa tem a permissão. Serve só para esconder ações na tela:
// a API confere de novo e responde 403. Enquanto o papel não chegou, mostra (a API decide)
export function useCan(permission: Permission): boolean {
    const { user } = useAuth()
    if (!user || user.activeRole === undefined) return true
    return can(user.activeRole, permission)
}