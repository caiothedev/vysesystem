import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/_lib/db"
import { HttpError, handleError, parseBody, requireAccess } from "@/_lib/api"
import { parseDateOnly, parseToday } from "@/_lib/dates"
import { createEntries, entryScope, financialEntryInclude, toFinancialEntry } from "@/_lib/finance"
import { contains, paginated, parseListQuery } from "@/_lib/pagination"
import { FINANCIAL_ENTRY_TYPES, createFinancialEntrySchema } from "@/_lib/schemas"
import type { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["dueDate", "createdAt", "amount", "partyName", "description"] as const
const typeSchema = z.enum(FINANCIAL_ENTRY_TYPES)
const statusSchema = z.enum(["OPEN", "OVERDUE", "PAID", "CANCELLED"])

// ?type=&status=OPEN|OVERDUE|PAID|CANCELLED&clientId=&today=&q=. Quem só recebe fiado (caixa) vê apenas as contas de clientes
export async function GET(req: Request) {
    try {
        const ctx = await requireAccess("credit.receive")
        const query = parseListQuery(req, { fields: SORT_FIELDS, default: "dueDate" })
        const params = new URL(req.url).searchParams
        const type = typeSchema.safeParse(params.get("type"))
        const status = statusSchema.safeParse(params.get("status"))
        const clientId = params.get("clientId")?.trim()

        const where: Prisma.FinancialEntryWhereInput = {
            AND: [
                entryScope(ctx),
                type.success ? { type: type.data } : {},
                clientId ? { clientId } : {},
                !status.success ? {} : status.data === "OVERDUE"
                    ? { status: "OPEN", dueDate: { lt: parseToday(params) } }
                    : { status: status.data },
                query.q ? { OR: [{ description: contains(query.q) }, { partyName: contains(query.q) }, { category: contains(query.q) }] } : {},
            ],
        }

        const db = getDb()
        const [entries, total] = await Promise.all([
            db.financialEntry.findMany({
                where,
                include: financialEntryInclude,
                orderBy: [{ [query.sortBy]: query.order }, { installment: "asc" }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.financialEntry.count({ where }),
        ])
        return NextResponse.json(paginated(entries.map(toFinancialEntry), total, query))
    } catch (error) {
        return handleError(error)
    }
}

// Conta avulsa (aluguel, energia, serviço prestado...). Fiado e compras geram as próprias contas
export async function POST(req: Request) {
    try {
        const ctx = await requireAccess("finance.manage")
        const data = await parseBody(req, createFinancialEntrySchema)

        const entries = await getDb().$transaction(async (tx) => {
            const client = data.clientId ? await tx.client.findFirst({ where: { id: data.clientId, companyId: ctx.companyId } }) : null
            if (data.clientId && !client) throw new HttpError("Cliente não encontrado", 404)
            const supplier = data.supplierId ? await tx.supplier.findFirst({ where: { id: data.supplierId, companyId: ctx.companyId } }) : null
            if (data.supplierId && !supplier) throw new HttpError("Fornecedor não encontrado", 404)

            return createEntries(tx, ctx, {
                type: data.type,
                description: data.description,
                category: data.category,
                amount: data.amount,
                dueDate: parseDateOnly(data.dueDate),
                installments: data.installments,
                clientId: client?.id,
                supplierId: supplier?.id,
                partyName: client?.name ?? supplier?.name,
            })
        })

        return NextResponse.json(entries.map(toFinancialEntry), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}
