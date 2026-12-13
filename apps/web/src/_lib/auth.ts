import "server-only"
import { createHash, randomBytes } from "node:crypto"
import { PublicUser } from "@vysesystem/types"
import { Prisma } from "@/generated/prisma/client"
import { getDb } from "@/_lib/db"
import { HttpError } from "@/_lib/errors"
import { hashPassword, verifyPassword, needsRehash } from "@/_lib/password"
import { revokeAllSessionRecords, touchSession, verifySessionToken } from "@/_lib/session"
import { toCompany } from "@/_lib/serializers"

export const userInclude = {
    memberships: { include: { company: true }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.UserInclude

export type UserWithMemberships = Prisma.UserGetPayload<{ include: typeof userInclude }>

export function toPublicUser(user: UserWithMemberships): PublicUser {
    // activeCompanyId só vale se o usuário ainda for membro dessa empresa
    const active = user.memberships.find(membership => membership.companyId === user.activeCompanyId)
    return {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        image: user.image ?? undefined,
        companies: user.memberships.map(membership => toCompany(membership.company)),
        activeCompanyId: active ? active.companyId : null,
        activeRole: active ? active.role : null,
        sessionVersion: user.sessionVersion,
    }
}

// Mesma mensagem para usuário inexistente e senha errada: não revela quais usuários existem
const INVALID_CREDENTIALS = "Usuário ou senha inválidos"

// Contas antigas podem ter maiúsculas no username; a busca ignora a caixa para continuarem entrando
function usernameEquals(username: string) {
    return { equals: username, mode: "insensitive" } satisfies Prisma.StringFilter
}

export async function registerUser(data: {
    name: string
    username: string
    email: string
    password: string
}): Promise<PublicUser> {
    const db = getDb()

    const existing = await db.user.findFirst({
        where: { OR: [{ username: usernameEquals(data.username) }, { email: data.email }] },
        select: { username: true },
    })
    if (existing) {
        throw new HttpError(
            existing.username.toLowerCase() === data.username ? "Nome de usuário já está em uso" : "E-mail já está em uso",
            409,
        )
    }

    const password = await hashPassword(data.password)

    try {
        // Toda conta nova já nasce com uma empresa ativa, senão o painel não tem onde guardar os dados
        const user = await db.$transaction(async (tx) => {
            const company = await tx.company.create({ data: { name: `Empresa de ${data.name}` } })
            return tx.user.create({
                data: {
                    name: data.name,
                    username: data.username,
                    email: data.email,
                    password,
                    activeCompanyId: company.id,
                    memberships: { create: { companyId: company.id, role: "OWNER" } },
                },
                include: userInclude,
            })
        })
        return toPublicUser(user)
    } catch (error) {
        // Cadastro simultâneo com o mesmo usuário/e-mail cai na restrição unique do banco
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new HttpError("Usuário ou e-mail já está em uso", 409)
        }
        throw error
    }
}

export async function loginUser(username: string, password: string): Promise<PublicUser> {
    const db = getDb()
    const user = await db.user.findFirst({
        where: { username: usernameEquals(username) },
        orderBy: { createdAt: "asc" },
        include: userInclude,
    })

    if (!user || !(await verifyPassword(password, user.password))) {
        throw new HttpError(INVALID_CREDENTIALS, 401)
    }

    if (needsRehash(user.password)) {
        await db.user.update({ where: { id: user.id }, data: { password: await hashPassword(password) } })
    }

    return toPublicUser(user)
}

export async function getUserFromSession(token: string | undefined): Promise<PublicUser | null> {
    const session = await verifySessionToken(token)
    if (!session) return null

    if (session.sid) {
        const record = await getDb().session.findFirst({
            where: { id: session.sid, userId: session.sub, revokedAt: null, expiresAt: { gt: new Date() } },
            select: { id: true },
        })
        if (!record) return null
    }

    const user = await getDb().user.findUnique({ where: { id: session.sub }, include: userInclude })
    // Trocar a senha incrementa sessionVersion e invalida os tokens antigos
    if (!user || user.sessionVersion !== session.ver) return null
    await touchSession(token)

    return toPublicUser(user)
}

// Logout: incrementar sessionVersion invalida o token atual (e os de outros dispositivos), mesmo que alguém tenha copiado o cookie
export async function revokeSessions(token: string | undefined): Promise<void> {
    const session = await verifySessionToken(token)
    if (!session) return

    await getDb().user.updateMany({
        where: { id: session.sub, sessionVersion: session.ver },
        data: { sessionVersion: { increment: 1 } },
    })
    await revokeAllSessionRecords(session.sub)
}

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000 // 30 minutos

export function hashResetToken(token: string): string {
    return createHash("sha256").update(token).digest("hex")
}

// Gera um token de recuperação para a conta, se usuário e e-mail baterem. Retorna o token em texto
// (para montar o link do e-mail) ou null; quem chama não deve revelar ao usuário qual dos dois aconteceu.
export async function createPasswordResetToken(username: string, email: string): Promise<{ token: string, email: string } | null> {
    const db = getDb()
    const user = await db.user.findFirst({
        where: { username: usernameEquals(username), email },
        select: { id: true, email: true },
    })
    if (!user) return null

    const token = randomBytes(32).toString("base64url")

    // Só o link mais recente vale
    await db.$transaction([
        db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
        db.passwordResetToken.create({
            data: {
                userId: user.id,
                tokenHash: hashResetToken(token),
                expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
            },
        }),
    ])

    return { token, email: user.email }
}

const INVALID_RESET_TOKEN = "Link de recuperação inválido ou expirado. Solicite um novo."

export async function resetPasswordWithToken(token: string, newPassword: string) {
    const password = await hashPassword(newPassword)

    await getDb().$transaction(async (tx) => {
        const resetToken = await tx.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) } })
        if (!resetToken || resetToken.usedAt || resetToken.expiresAt <= new Date()) {
            throw new HttpError(INVALID_RESET_TOKEN, 400)
        }

        // O filtro usedAt: null garante uso único mesmo com duas requisições simultâneas
        const { count } = await tx.passwordResetToken.updateMany({
            where: { id: resetToken.id, usedAt: null },
            data: { usedAt: new Date() },
        })
        if (count === 0) throw new HttpError(INVALID_RESET_TOKEN, 400)

        // Incrementar sessionVersion derruba as sessões abertas com a senha antiga
        await tx.user.update({
            where: { id: resetToken.userId },
            data: { password, sessionVersion: { increment: 1 } },
        })
        await tx.session.updateMany({
            where: { userId: resetToken.userId, revokedAt: null },
            data: { revokedAt: new Date() },
        })
    })

    return { success: true, message: "Senha alterada com sucesso" }
}
function uniqueConflict(error: unknown): HttpError | null {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return null
    const target = JSON.stringify(error.meta ?? {})
    return new HttpError(target.includes("email") ? "E-mail já está em uso" : "Nome de usuário já está em uso", 409)
}

export async function updateProfile(userId: string, data: { name?: string, username?: string, email?: string }): Promise<PublicUser> {
    const db = getDb()

    // Mesma regra do cadastro: o username não pode colidir com outro ignorando maiúsculas
    if (data.username) {
        const taken = await db.user.findFirst({ where: { username: usernameEquals(data.username), id: { not: userId } }, select: { id: true } })
        if (taken) throw new HttpError("Nome de usuário já está em uso", 409)
    }
    if (data.email) {
        const taken = await db.user.findFirst({ where: { email: data.email, id: { not: userId } }, select: { id: true } })
        if (taken) throw new HttpError("E-mail já está em uso", 409)
    }

    try {
        const user = await db.user.update({ where: { id: userId }, data, include: userInclude })
        return toPublicUser(user)
    } catch (error) {
        throw uniqueConflict(error) ?? error
    }
}

// Confere a senha atual, grava a nova e incrementa sessionVersion (derruba as outras sessões). Retorna a nova versão
export async function changePassword(userId: string, currentPassword: string, newPassword: string): Promise<number> {
    const db = getDb()
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { password: true } })
    if (!(await verifyPassword(currentPassword, user.password))) throw new HttpError("Senha atual incorreta", 400)
    if (await verifyPassword(newPassword, user.password)) throw new HttpError("A nova senha deve ser diferente da atual", 400)

    const updated = await db.user.update({
        where: { id: userId },
        data: { password: await hashPassword(newPassword), sessionVersion: { increment: 1 } },
        select: { sessionVersion: true },
    })
    // Links de recuperação pedidos antes da troca deixam de valer
    await db.passwordResetToken.deleteMany({ where: { userId } })
    await revokeAllSessionRecords(userId)
    return updated.sessionVersion
}

// Exclui a conta. Empresas em que o usuário é o único membro são apagadas (com todos os dados).
// Se ele é o único proprietário de uma empresa com outros membros, a exclusão é recusada até ele promover alguém
export async function deleteAccount(userId: string, password: string) {
    const db = getDb()
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { password: true } })
    if (!(await verifyPassword(password, user.password))) throw new HttpError("Senha incorreta", 400)

    await db.$transaction(async (tx) => {
        const memberships = await tx.membership.findMany({ where: { userId }, include: { company: { select: { name: true } } } })

        for (const membership of memberships) {
            await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${membership.companyId} FOR UPDATE`
            const others = await tx.membership.findMany({ where: { companyId: membership.companyId, userId: { not: userId } }, select: { role: true } })

            if (others.length === 0) {
                await tx.company.delete({ where: { id: membership.companyId } })
            } else if (membership.role === "OWNER" && !others.some(other => other.role === "OWNER")) {
                throw new HttpError(`Você é o único proprietário de "${membership.company.name}". Promova outro membro antes de excluir a conta.`, 409)
            }
        }

        // Cascade apaga os vínculos e tokens; registros de auditoria, movimentações e caixas mantêm o nome gravado
        await tx.user.delete({ where: { id: userId } })
    })
}