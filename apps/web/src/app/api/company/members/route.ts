import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { memberInclude, toMember } from "@/_lib/members"
import { addMemberSchema } from "@/_lib/schemas"

const ROLE_LABEL = { OWNER: "proprietário", MANAGER: "gerente", CASHIER: "caixa" } as const

export async function GET() {
    try {
        const { companyId } = await requireAccess("company.manage")
        const memberships = await getDb().membership.findMany({
            where: { companyId },
            include: memberInclude,
            orderBy: { createdAt: "asc" },
        })
        return NextResponse.json(memberships.map(toMember))
    } catch (error) {
        return handleError(error)
    }
}

// Adiciona à empresa ativa um usuário que já tem conta, pelo nome de usuário
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("company.manage")
        const { username, role } = await parseBody(req, addMemberSchema)

        const membership = await getDb().$transaction(async (tx) => {
            const user = await tx.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } })
            if (!user) throw new HttpError("Usuário não encontrado", 404)

            const existing = await tx.membership.findUnique({ where: { userId_companyId: { userId: user.id, companyId: ctx.companyId } } })
            if (existing) throw new HttpError("Esse usuário já é membro da empresa", 409)

            const membership = await tx.membership.create({
                data: { userId: user.id, companyId: ctx.companyId, role },
                include: memberInclude,
            })
            // Quem ainda não tem empresa ativa passa a usar esta
            if (!user.activeCompanyId) {
                await tx.user.update({ where: { id: user.id }, data: { activeCompanyId: ctx.companyId } })
            }

            await recordAudit(tx, ctx, {
                action: "MEMBER_ADDED",
                entity: "Membership",
                entityId: user.id,
                summary: `${user.name} adicionado como ${ROLE_LABEL[role]}`,
                details: { username: user.username, role },
            })
            return membership
        })

        return NextResponse.json(toMember(membership), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}