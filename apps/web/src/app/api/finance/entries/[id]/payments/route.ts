import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { payEntry, toFinancialEntry } from "@/_lib/finance"
import { financialPaymentSchema } from "@/_lib/schemas"

// Paga ou recebe uma conta, no todo ou em parte. O operador de caixa só alcança o fiado (ver entryScope)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("credit.receive")
        const { id } = await params
        const data = await parseBody(req, financialPaymentSchema)
        const entry = await getDb().$transaction(tx => payEntry(tx, ctx, id, data))
        return NextResponse.json(toFinancialEntry(entry), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}
