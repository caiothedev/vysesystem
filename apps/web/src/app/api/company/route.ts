import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { toCompany } from "@/_lib/serializers"
import { companySchema } from "@/_lib/schemas"

// Atualiza a empresa ativa do usuário logado; o id vem da sessão, nunca do corpo da requisição
export async function PATCH(req: Request) {
    try {
        const ctx = await requireAccess("company.manage")
        const { companyId } = ctx
        const data = await parseBody(req, companySchema.partial())
        const company = await getDb().$transaction(async (tx) => {
            const before = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { maxDiscountPercent: true } })
            const updated = await tx.company.update({ where: { id: companyId }, data })
            const [from, to] = [Number(before.maxDiscountPercent), Number(updated.maxDiscountPercent)]
            if (from !== to) {
                await recordAudit(tx, ctx, {
                    action: "DISCOUNT_LIMIT_CHANGED",
                    entity: "Company",
                    entityId: companyId,
                    summary: `Limite de desconto alterado de ${from}% para ${to}%`,
                    details: { from, to },
                })
            }
            return updated
        })
        return NextResponse.json(toCompany(company))
    } catch (error) {
        return handleError(error)
    }
}