import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireUser } from "@/_lib/api"
import { toPublicUser, userInclude } from "@/_lib/auth"
import { switchCompanySchema } from "@/_lib/schemas"

// Troca a empresa ativa (a que filtra todos os dados do painel). Só vale para empresas das quais o usuário é membro
export async function PUT(req: Request) {
    try {
        const sessionUser = await requireUser()
        const { companyId } = await parseBody(req, switchCompanySchema)

        const membership = await getDb().membership.findUnique({ where: { userId_companyId: { userId: sessionUser.id, companyId } } })
        // 404 também para empresa inexistente: não revela quais empresas existem
        if (!membership) throw new HttpError("Empresa não encontrada", 404)

        const user = await getDb().user.update({ where: { id: sessionUser.id }, data: { activeCompanyId: companyId }, include: userInclude })
        return NextResponse.json(toPublicUser(user))
    } catch (error) {
        return handleError(error)
    }
}