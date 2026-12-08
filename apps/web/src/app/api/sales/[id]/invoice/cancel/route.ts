import { NextResponse } from "next/server"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { cancelInvoice } from "@/_lib/invoices/service"
import { cancelInvoiceSchema } from "@/_lib/schemas"

// Cancela na SEFAZ a NFC-e autorizada da venda (dentro do prazo). A venda continua concluída:
// para desfazê-la, cancele a venda depois
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("invoices.cancel")
        const { id } = await params
        const { justification } = await parseBody(req, cancelInvoiceSchema)
        return NextResponse.json(await cancelInvoice(ctx, id, justification))
    } catch (error) {
        return handleError(error)
    }
}