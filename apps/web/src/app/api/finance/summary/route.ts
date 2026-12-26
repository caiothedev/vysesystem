import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { parseToday } from "@/_lib/dates"
import { getFinancialSummary } from "@/_lib/finance"

// Totais em aberto, vencidos e a vencer em 7 dias: GET /api/finance/summary?today=2026-12-25
export async function GET(req: Request) {
    try {
        const ctx = await requireAccess("credit.receive")
        return NextResponse.json(await getFinancialSummary(ctx, parseToday(new URL(req.url).searchParams)))
    } catch (error) {
        return handleError(error)
    }
}
