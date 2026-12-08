import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { syncInvoice } from "@/_lib/invoices/service"

// Consulta no provedor a situação de uma NFC-e que ficou em processamento
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("invoices.emit")
        const { id } = await params
        return NextResponse.json(await syncInvoice(ctx, id))
    } catch (error) {
        return handleError(error)
    }
}