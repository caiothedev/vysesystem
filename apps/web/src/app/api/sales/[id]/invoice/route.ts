import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { emitInvoice, getSaleInvoice } from "@/_lib/invoices/service"

// NFC-e da venda, ou null se ainda não houver
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("sales.read")
        const { id } = await params
        return NextResponse.json(await getSaleInvoice(ctx, id))
    } catch (error) {
        return handleError(error)
    }
}

// Emite (ou reemite, depois de uma rejeição) a NFC-e da venda. Responde 201 com a nota, autorizada ou não:
// o status diz o resultado e message traz o motivo de uma rejeição
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("invoices.emit")
        const { id } = await params
        return NextResponse.json(await emitInvoice(ctx, id), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}