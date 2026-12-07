import "server-only"
import type { Member } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"
import { HttpError } from "@/_lib/errors"

export const memberInclude = { user: { select: { name: true, username: true, email: true } } } satisfies Prisma.MembershipInclude

export function toMember(membership: Prisma.MembershipGetPayload<{ include: typeof memberInclude }>): Member {
    return {
        userId: membership.userId,
        name: membership.user.name,
        username: membership.user.username,
        email: membership.user.email,
        role: membership.role,
        joinedAt: membership.createdAt.toISOString(),
    }
}

// Toda empresa precisa de pelo menos um OWNER. Chame com a empresa travada (lockCompany)
export async function assertNotLastOwner(tx: Prisma.TransactionClient, companyId: string, userId: string) {
    const owners = await tx.membership.findMany({ where: { companyId, role: "OWNER" }, select: { userId: true } })
    if (owners.length === 1 && owners[0].userId === userId) {
        throw new HttpError("A empresa precisa de pelo menos um proprietário. Promova outro membro antes.", 409)
    }
}

// Depois de sair de uma empresa, a empresa ativa passa para outra da qual o usuário ainda é membro (ou nenhuma)
export async function resetActiveCompany(tx: Prisma.TransactionClient, userId: string, leftCompanyId: string) {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { activeCompanyId: true } })
    if (user?.activeCompanyId !== leftCompanyId) return

    const next = await tx.membership.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } })
    await tx.user.update({ where: { id: userId }, data: { activeCompanyId: next?.companyId ?? null } })
}