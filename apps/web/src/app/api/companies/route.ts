import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireUser } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { toPublicUser, userInclude } from "@/_lib/auth"
import { createCompanySchema } from "@/_lib/schemas"

// Teto de empresas por conta: evita que uma conta crie empresas sem fim
const MAX_COMPANIES_PER_USER = 20

// Cria uma empresa com o usuário logado como proprietário e a torna a empresa ativa. Responde com o usuário atualizado
export async function POST(req: Request) {
    try {
        const sessionUser = await requireUser()
        const data = await parseBody(req, createCompanySchema)

        const user = await getDb().$transaction(async (tx) => {
            // Trava o usuário para duas criações simultâneas não furarem o teto
            await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${sessionUser.id} FOR UPDATE`
            const count = await tx.membership.count({ where: { userId: sessionUser.id } })
            if (count >= MAX_COMPANIES_PER_USER) throw new HttpError(`Limite de ${MAX_COMPANIES_PER_USER} empresas por conta atingido`, 409)

            const company = await tx.company.create({
                data: {
                    name: data.name,
                    cnpj: data.cnpj ?? "",
                    members: { create: { userId: sessionUser.id, role: "OWNER" } },
                },
            })

            await recordAudit(tx, { userId: sessionUser.id, userName: sessionUser.name, companyId: company.id, role: "OWNER" }, {
                action: "COMPANY_CREATED",
                entity: "Company",
                entityId: company.id,
                summary: `Empresa "${company.name}" criada`,
            })

            return tx.user.update({ where: { id: sessionUser.id }, data: { activeCompanyId: company.id }, include: userInclude })
        })

        return NextResponse.json(toPublicUser(user), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}