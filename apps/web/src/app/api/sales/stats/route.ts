import { NextResponse } from "next/server"
import { handleError, requireAccess } from "@/_lib/api"
import { getSalesStats } from "@/_lib/sales-report"
import { saleListFilters } from "@/_lib/sales-query"

export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("sales.report")
        const { status: _, ...filters } = saleListFilters(new URL(req.url).searchParams)
        return NextResponse.json(await getSalesStats(companyId, filters))
    } catch (error) {
        return handleError(error)
    }
}