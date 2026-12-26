import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, requireAccess } from "@/_lib/api"
import { parseToday } from "@/_lib/dates"
import { clientCredit } from "@/_lib/finance"

// Fiado em aberto, vencido e limite disponível do cliente
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { companyId } = await requireAccess("credit.receive")
        const { id } = await params
        const client = await getDb().client.findFirst({ where: { id, companyId } })
        if (!client) throw new HttpError("Cliente não encontrado", 404)
        return NextResponse.json(await clientCredit(getDb(), client, parseToday(new URL(req.url).searchParams)))
    } catch (error) {
        return handleError(error)
    }
}
