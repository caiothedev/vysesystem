import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { getCashRegisterDetails, openKey, toCashRegister } from "@/_lib/cash"
import { nextNumber } from "@/_lib/counters"
import { paginated, parseListQuery } from "@/_lib/pagination"
import { can } from "@/_lib/permissions"
import { openCashRegisterSchema } from "@/_lib/schemas"
import { createdAtRange, parseDateParam } from "@/_lib/sales-query"
import { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["openedAt", "number", "closedAt", "difference"] as const
const statusSchema = z.enum(["OPEN", "CLOSED"])

// Histórico de caixas: ?status=&from=&to= (pela abertura). Sem cash.manage, só os caixas do próprio usuário
export async function GET(req: Request) {
    try {
        const ctx = await requireAccess("cash.operate")
        const query = parseListQuery(req, { fields: SORT_FIELDS, default: "openedAt", order: "desc" })
        const params = new URL(req.url).searchParams
        const status = statusSchema.safeParse(params.get("status"))
        const openedAt = createdAtRange(parseDateParam(params, "from"), parseDateParam(params, "to"))

        const where: Prisma.CashRegisterWhereInput = {
            companyId: ctx.companyId,
            ...(can(ctx.role, "cash.manage") ? {} : { openedById: ctx.userId }),
            ...(status.success ? { status: status.data } : {}),
            ...(openedAt ? { openedAt } : {}),
        }

        const db = getDb()
        const [registers, total] = await Promise.all([
            db.cashRegister.findMany({
                where,
                // closedAt e difference são nulos nos caixas abertos: ficam no fim da lista
                orderBy: [
                    query.sortBy === "closedAt" || query.sortBy === "difference"
                        ? { [query.sortBy]: { sort: query.order, nulls: "last" } }
                        : { [query.sortBy]: query.order },
                    { id: "asc" },
                ],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.cashRegister.count({ where }),
        ])
        return NextResponse.json(paginated(registers.map(toCashRegister), total, query))
    } catch (error) {
        return handleError(error)
    }
}

// Abre o caixa do usuário logado. Cada usuário tem no máximo um caixa aberto por empresa
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("cash.operate")
        const data = await parseBody(req, openCashRegisterSchema)

        try {
            const register = await getDb().$transaction(async (tx) => tx.cashRegister.create({
                data: {
                    companyId: ctx.companyId,
                    number: await nextNumber(tx, ctx.companyId, "cashRegisterCounter"),
                    openKey: openKey(ctx),
                    openedById: ctx.userId,
                    openedByName: ctx.userName,
                    openingAmount: data.openingAmount,
                    notes: data.notes,
                },
            }))

            return NextResponse.json(await getCashRegisterDetails(getDb(), register), { status: 201 })
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
                throw new HttpError("Você já tem um caixa aberto. Feche-o antes de abrir outro.", 409)
            }
            throw error
        }
    } catch (error) {
        return handleError(error)
    }
}