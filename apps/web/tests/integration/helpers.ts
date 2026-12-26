import type { MemberRole } from "@vysesystem/types"
import { getDb } from "@/_lib/db"
import { hashPassword } from "@/_lib/password"
import { SESSION_COOKIE, createSessionToken, recordSession } from "@/_lib/session"
import { cookieJar } from "./cookies"

export function jsonRequest(url: string, body: unknown, method = "POST"): Request {
    return new Request(`http://localhost:3000${url}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    })
}

export function routeParams(id: string) {
    return { params: Promise.resolve({ id }) }
}

// Usuário com uma empresa ativa, como o cadastro cria
export async function createUser(overrides: { username?: string, email?: string, password?: string, role?: MemberRole, name?: string } = {}) {
    const db = getDb()
    const company = await db.company.create({ data: { name: "Empresa Teste" } })
    const user = await db.user.create({
        data: {
            name: overrides.name ?? "Usuário Teste",
            username: overrides.username ?? "teste",
            email: overrides.email ?? "teste@exemplo.com",
            password: await hashPassword(overrides.password ?? "senha-antiga-123"),
            activeCompanyId: company.id,
            memberships: { create: { companyId: company.id, role: overrides.role ?? "OWNER" } },
        },
    })
    return { user, company }
}

// Grava a sessão (sem o registro no banco a API responde 401), coloca o cookie no "navegador" simulado e devolve o token
export async function signIn(userId: string, sessionVersion = 0): Promise<string> {
    const token = await createSessionToken(userId, sessionVersion)
    await recordSession(token, new Request("http://localhost:3000/api/auth/login"))
    cookieJar.set(SESSION_COOKIE, token)
    return token
}

// Mais um usuário na mesma empresa, com o papel dado
export async function addMember(companyId: string, role: MemberRole, username = role.toLowerCase()) {
    return getDb().user.create({
        data: {
            name: `Usuário ${role}`,
            username,
            email: `${username}@exemplo.com`,
            password: await hashPassword("senha-de-teste-123"),
            activeCompanyId: companyId,
            memberships: { create: { companyId, role } },
        },
    })
}

export function getRequest(url: string): Request {
    return new Request(`http://localhost:3000${url}`)
}

export function emptyRequest(url: string, method: string): Request {
    return new Request(`http://localhost:3000${url}`, { method })
}

// Produto da empresa com o próximo código livre
export async function createProduct(companyId: string, stock: number, price = 10, cost = 1) {
    const db = getDb()
    const code = ((await db.product.aggregate({ where: { companyId }, _max: { code: true } }))._max.code ?? 0) + 1
    return db.product.create({
        data: { companyId, code, name: `Produto ${code}`, finalPrice: price, unitCost: cost, quantityInStock: stock },
    })
}

export async function stockOf(productId: string) {
    return Number((await getDb().product.findUniqueOrThrow({ where: { id: productId } })).quantityInStock)
}