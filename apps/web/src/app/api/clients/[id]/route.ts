import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { assertCreditLimitAccess } from "@/_lib/finance"
import { toClient } from "@/_lib/serializers"
import { clientSchema } from "@/_lib/schemas"

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("clients.write")
        const { companyId } = ctx
        const { id } = await params
        const data = await parseBody(req, clientSchema.partial())
        assertCreditLimitAccess(ctx, data)

        const db = getDb()
        // updateMany filtra pela empresa: um id de outra empresa não é alterado
        const { count } = await db.client.updateMany({ where: { id, companyId }, data })
        if (count === 0) throw new HttpError("Cliente não encontrado", 404)

        const client = await db.client.findUniqueOrThrow({ where: { id } })
        return NextResponse.json(toClient(client))
    } catch (error) {
        return handleError(error)
    }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("clients.delete")
        const { id } = await params

        await getDb().$transaction(async (tx) => {
            const client = await tx.client.findFirst({ where: { id, companyId: ctx.companyId } })
            if (!client) throw new HttpError("Cliente não encontrado", 404)

            const owed = await tx.financialEntry.count({ where: { clientId: id, type: "RECEIVABLE", status: "OPEN" } })
            if (owed > 0) throw new HttpError(`${client.name} tem contas em aberto. Receba ou cancele-as no Financeiro antes de excluir.`, 409)

            await tx.client.delete({ where: { id } })
            await recordAudit(tx, ctx, {
                action: "CLIENT_DELETED",
                entity: "Client",
                entityId: id,
                summary: `Cliente ${client.name} excluído`,
                details: { name: client.name, email: client.email },
            })
        })

        return new NextResponse(null, { status: 204 })
    } catch (error) {
        return handleError(error)
    }
}