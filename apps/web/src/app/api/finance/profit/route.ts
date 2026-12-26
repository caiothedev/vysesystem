import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { parseFiscalParams } from "@/_lib/fiscal"
import { getProfitReport } from "@/_lib/profit"

// Resultado do mês e dos 11 anteriores: GET /api/finance/profit?month=2026-12&timeZone=America/Sao_Paulo
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("finance.manage")
        const period = parseFiscalParams(new URL(req.url).searchParams)
        return NextResponse.json(await getProfitReport(companyId, period))
    } catch (error) {
        return handleError(error)
    }
}
