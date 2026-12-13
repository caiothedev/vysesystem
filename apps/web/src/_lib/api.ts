import "server-only"
import { randomUUID } from "node:crypto"
import { cookies, headers } from "next/headers"
import { NextResponse } from "next/server"
import { z } from "zod"
import type { MemberRole, PublicUser } from "@vysesystem/types"
import { getUserFromSession } from "@/_lib/auth"
import {  FORBIDDEN, can, type Permission } from "@/_lib/permissions"
import { HttpError } from "@/_lib/errors"
import { SESSION_COOKIE } from "@/_lib/session"
export { HttpError }

export function jsonError(message: string, status: number, details?: unknown) {
    return NextResponse.json({ message, ...(details ? { details } : {}) }, { status })
}

// Converte erros conhecidos em respostas JSON padronizadas
export function handleError(error: unknown) {
    const correlationId = randomUUID()
    if (error instanceof HttpError) {
        return NextResponse.json({ message: error.message, correlationId }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
        return NextResponse.json({
            message: error.issues[0]?.message ?? "Dados inválidos",
            correlationId,
            details: z.flattenError(error).fieldErrors,
        }, { status: 400 })
    }
    if (error instanceof SyntaxError) {
        return NextResponse.json({ message: "Corpo da requisição inválido", correlationId }, { status: 400 })
    }
    console.error(JSON.stringify({ level: "error", event: "api_error", correlationId, error: error instanceof Error ? error.message : String(error) }))
    return NextResponse.json({ message: "Erro interno do servidor", correlationId }, { status: 500 })
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
    return schema.parse(await req.json())
}

// Token da sessão: o cookie httpOnly (navegador e desktop) ou o cabeçalho Authorization: Bearer (app mobile,
// onde cookies não são confiáveis). O Bearer não é enviado sozinho pelo navegador, então não abre brecha de CSRF
export async function getSessionToken(): Promise<string | undefined> {
    const cookie = (await cookies()).get(SESSION_COOKIE)?.value
    if (cookie) return cookie
    const authorization = (await headers()).get("authorization")
    const match = authorization?.match(/^Bearer\s+(\S+)$/i)
    return match?.[1]
}

// Usuário logado, ou 401
export async function requireUser(): Promise<PublicUser> {
    const user = await getUserFromSession(await getSessionToken())
    if (!user) throw new HttpError("Não autenticado", 401)
    return user
}

// Quem está agindo e em qual empresa. Os nomes vão para os registros de auditoria e de movimentação
export type AccessContext = {
    userId: string
    userName: string
    companyId: string
    role: MemberRole
}

// Empresa ativa do usuário logado, com o papel dele nela; todos os dados do painel são filtrados por ela.
// Com permission, responde 403 se o papel não a tiver.
export async function requireAccess(permission?: Permission): Promise<AccessContext> {
    const user = await requireUser()
    if (!user.activeCompanyId || !user.activeRole) throw new HttpError("Nenhuma empresa ativa selecionada", 400)
    if (permission && !can(user.activeRole, permission)) {
        throw new HttpError(FORBIDDEN, 403)
    }

    return { userId: user.id, userName: user.name, companyId: user.activeCompanyId, role: user.activeRole }
}