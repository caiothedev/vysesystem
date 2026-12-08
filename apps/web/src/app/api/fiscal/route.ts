import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { getFiscalReport, parseFiscalParams } from "@/_lib/fiscal"

// Apuração mensal: GET /api/fiscal?month=2026-12&timeZone=America/Sao_Paulo
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("sales.report")
        const period = parseFiscalParams(new URL(req.url).searchParams)
        return NextResponse.json(await getFiscalReport(companyId, period))
    } catch (error) {
        return handleError(error)
    }
}