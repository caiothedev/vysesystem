import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"

export async function GET() {
    try {
        await getDb().$queryRaw`SELECT 1`
        return NextResponse.json({
            status: "ok",
            service: "vysesystem-web",
            database: "ok",
            timestamp: new Date().toISOString(),
        })
    } catch {
        return NextResponse.json({
            status: "degraded",
            service: "vysesystem-web",
            database: "error",
            timestamp: new Date().toISOString(),
        }, { status: 503 })
    }
}
