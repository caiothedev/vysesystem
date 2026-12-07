import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { getCashRegisterDetails, getCashSummary, lockRegisterForUpdate } from "@/_lib/cash"
import { toCents } from "@/_lib/format"
import { closeCashRegisterSchema } from "@/_lib/schemas"

// Fecha o caixa com o dinheiro contado na gaveta. Grava o esperado e a diferença (sobra positiva, falta negativa).
// Quem abriu fecha o próprio caixa; com cash.manage, dá para fechar o de outro usuário (ex.: esquecido aberto)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("cash.operate")
        const { id } = await params
        const data = await parseBody(req, closeCashRegisterSchema)

        const db = getDb()
        const register = await db.$transaction(async (tx) => {
            const register = await lockRegisterForUpdate(tx, ctx, id)
            const { expectedCash } = await getCashSummary(tx, register)
            const difference = toCents(data.closingAmount - expectedCash)

            const closed = await tx.cashRegister.update({
                where: { id },
                data: {
                    status: "CLOSED",
                    openKey: null,
                    closedById: ctx.userId,
                    closedByName: ctx.userName,
                    closedAt: new Date(),
                    expectedAmount: expectedCash,
                    closingAmount: data.closingAmount,
                    difference,
                    notes: [register.notes, data.notes].filter(Boolean).join("\n") || null,
                },
            })

            await recordAudit(tx, ctx, {
                action: "CASH_REGISTER_CLOSED",
                entity: "CashRegister",
                entityId: id,
                summary: `Caixa #${register.number} de ${register.openedByName} fechado` +
                    (difference === 0 ? " sem diferença" : ` com ${difference > 0 ? "sobra" : "falta"} de R$ ${Math.abs(difference).toFixed(2)}`),
                details: { number: register.number, expected: expectedCash, counted: data.closingAmount, difference },
            })
            return closed
        })

        return NextResponse.json(await getCashRegisterDetails(db, register))
    } catch (error) {
        return handleError(error)
    }
}