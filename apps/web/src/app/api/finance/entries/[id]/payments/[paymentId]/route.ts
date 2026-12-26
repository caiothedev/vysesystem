import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, requireAccess } from "@/_lib/api"
import { reversePayment, toFinancialEntry } from "@/_lib/finance"

// Estorna uma baixa lançada errada; a conta volta a ficar aberta
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string, paymentId: string }> }) {
    try {
        const ctx = await requireAccess("finance.manage")
        const { id, paymentId } = await params
        const entry = await getDb().$transaction(tx => reversePayment(tx, ctx, id, paymentId))
        return NextResponse.json(toFinancialEntry(entry))
    } catch (error) {
        return handleError(error)
    }
}
