import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { lockCompany } from "@/_lib/counters"
import { assertNotLastOwner, memberInclude, resetActiveCompany, toMember } from "@/_lib/members"
import { updateMemberSchema } from "@/_lib/schemas"

type Params = { params: Promise<{ userId: string }> }

export async function PATCH(req: Request, { params }: Params) {
    try {
        const ctx = await requireAccess("company.manage")
        const { userId } = await params
        const { role } = await parseBody(req, updateMemberSchema)

        const membership = await getDb().$transaction(async (tx) => {
            await lockCompany(tx, ctx.companyId)
            const current = await tx.membership.findUnique({
                where: { userId_companyId: { userId, companyId: ctx.companyId } },
                include: memberInclude,
            })
            if (!current) throw new HttpError("Membro não encontrado", 404)
            if (current.role === role) return current

            if (current.role === "OWNER") await assertNotLastOwner(tx, ctx.companyId, userId)

            const updated = await tx.membership.update({ where: { id: current.id }, data: { role }, include: memberInclude })
            await recordAudit(tx, ctx, {
                action: "MEMBER_ROLE_CHANGED",
                entity: "Membership",
                entityId: userId,
                summary: `Papel de ${current.user.name} alterado de ${current.role} para ${role}`,
                details: { username: current.user.username, from: current.role, to: role },
            })
            return updated
        })

        return NextResponse.json(toMember(membership))
    } catch (error) {
        return handleError(error)
    }
}

// Remove o usuário da empresa (a conta dele continua existindo). Também serve para o próprio OWNER sair
export async function DELETE(_req: Request, { params }: Params) {
    try {
        const ctx = await requireAccess("company.manage")
        const { userId } = await params

        await getDb().$transaction(async (tx) => {
            await lockCompany(tx, ctx.companyId)
            const current = await tx.membership.findUnique({
                where: { userId_companyId: { userId, companyId: ctx.companyId } },
                include: memberInclude,
            })
            if (!current) throw new HttpError("Membro não encontrado", 404)
            if (current.role === "OWNER") await assertNotLastOwner(tx, ctx.companyId, userId)

            await tx.membership.delete({ where: { id: current.id } })
            await resetActiveCompany(tx, userId, ctx.companyId)
            await recordAudit(tx, ctx, {
                action: "MEMBER_REMOVED",
                entity: "Membership",
                entityId: userId,
                summary: `${current.user.name} removido da empresa`,
                details: { username: current.user.username, role: current.role },
            })
        })

        return new NextResponse(null, { status: 204 })
    } catch (error) {
        return handleError(error)
    }
}