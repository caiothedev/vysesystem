import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { parseDateOnly } from "@/_lib/dates"
import { financialEntryInclude, toFinancialEntry } from "@/_lib/finance"
import { updateFinancialEntrySchema } from "@/_lib/schemas"

// Edita descrição, categoria e vencimento de uma conta aberta, ou a cancela.
// O valor não muda depois de criado: cancele e lance de novo
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("finance.manage")
        const { id } = await params
        const { dueDate, status, ...data } = await parseBody(req, updateFinancialEntrySchema)

        const entry = await getDb().$transaction(async (tx) => {
            // Trava a conta: um pagamento simultâneo não pode cair numa conta que está sendo cancelada
            await tx.$queryRaw`SELECT "id" FROM "FinancialEntry" WHERE "id" = ${id} FOR UPDATE`
            const current = await tx.financialEntry.findFirst({ where: { id, companyId: ctx.companyId } })
            if (!current) throw new HttpError("Conta não encontrada", 404)
            if (current.status !== "OPEN") throw new HttpError("Só contas em aberto podem ser alteradas", 409)

            if (status === "CANCELLED") {
                if (current.saleId) throw new HttpError("Esta conta é o fiado de uma venda. Cancele ou devolva a venda.", 409)
                if (current.purchaseId) throw new HttpError("Esta conta é de uma entrada de mercadoria. Cancele a entrada.", 409)
                if (Number(current.paidAmount) > 0) throw new HttpError("Estorne os pagamentos antes de cancelar a conta", 409)
                await recordAudit(tx, ctx, {
                    action: "FINANCIAL_ENTRY_CANCELLED",
                    entity: "FinancialEntry",
                    entityId: id,
                    summary: `Conta cancelada: ${current.description}`,
                    details: { type: current.type, amount: Number(current.amount) },
                })
            }

            return tx.financialEntry.update({
                where: { id },
                data: {
                    ...data,
                    ...(dueDate ? { dueDate: parseDateOnly(dueDate) } : {}),
                    ...(status ? { status, settledAt: new Date() } : {}),
                },
                include: financialEntryInclude,
            })
        })

        return NextResponse.json(toFinancialEntry(entry))
    } catch (error) {
        return handleError(error)
    }
}
