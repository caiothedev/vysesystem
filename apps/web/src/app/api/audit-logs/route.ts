import { NextResponse } from "next/server"
import type { AuditAction } from "@vysesystem/types"
import { getDb } from "@/_lib/db"
import { handleError, requireAccess } from "@/_lib/api"
import { AUDIT_ACTIONS, toAuditLogEntry } from "@/_lib/audit"
import { contains, paginated, parseListQuery } from "@/_lib/pagination"
import { createdAtRange, parseDateParam } from "@/_lib/sales-query"
import type { Prisma } from "@/generated/prisma/client"

// ?action=SALE_CANCELLED&entity=Product&entityId=&from=&to=&q= (busca no resumo e no nome de quem fez)
export async function GET(req: Request) {
    try {
        const { companyId } = await requireAccess("audit.read")
        const query = parseListQuery(req, { fields: ["createdAt"] as const, default: "createdAt", order: "desc" })
        const params = new URL(req.url).searchParams

        const action = params.get("action") as AuditAction | null
        const entity = params.get("entity")?.trim()
        const entityId = params.get("entityId")?.trim()
        const createdAt = createdAtRange(parseDateParam(params, "from"), parseDateParam(params, "to"))

        const where: Prisma.AuditLogWhereInput = {
            companyId,
            ...(action && AUDIT_ACTIONS.includes(action) ? { action } : {}),
            ...(entity ? { entity } : {}),
            ...(entityId ? { entityId } : {}),
            ...(createdAt ? { createdAt } : {}),
            ...(query.q ? { OR: [{ summary: contains(query.q) }, { userName: contains(query.q) }] } : {}),
        }

        const db = getDb()
        const [logs, total] = await Promise.all([
            db.auditLog.findMany({
                where,
                orderBy: [{ createdAt: query.order }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.auditLog.count({ where }),
        ])
        return NextResponse.json(paginated(logs.map(toAuditLogEntry), total, query))
    } catch (error) {
        return handleError(error)
    }
}