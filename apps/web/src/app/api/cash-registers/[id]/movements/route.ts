import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { getCashSummary, lockRegisterForUpdate, toCashMovement } from "@/_lib/cash"
import { cashMovementSchema } from "@/_lib/schemas"

// Sangria (WITHDRAWAL) ou suprimento (DEPOSIT) no caixa aberto. A sangria não pode passar do dinheiro esperado na gaveta
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("cash.operate")
        const { id } = await params
        const data = await parseBody(req, cashMovementSchema)

        const movement = await getDb().$transaction(async (tx) => {
            const register = await lockRegisterForUpdate(tx, ctx, id)

            if (data.type === "WITHDRAWAL") {
                const { expectedCash } = await getCashSummary(tx, register)
                if (data.amount > expectedCash) {
                    throw new HttpError("Valor da sangria maior que o dinheiro no caixa", 409)
                }
            }

            return tx.cashMovement.create({
                data: {
                    companyId: ctx.companyId,
                    cashRegisterId: id,
                    type: data.type,
                    amount: data.amount,
                    reason: data.reason,
                    userId: ctx.userId,
                    userName: ctx.userName,
                },
            })
        })

        return NextResponse.json(toCashMovement(movement), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}