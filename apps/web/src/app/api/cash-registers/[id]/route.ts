import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, requireAccess } from "@/_lib/api"
import { findVisibleRegister, getCashRegisterDetails } from "@/_lib/cash"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const ctx = await requireAccess("cash.operate")
        const { id } = await params
        const db = getDb()
        const register = await findVisibleRegister(db, ctx, id)
        return NextResponse.json(await getCashRegisterDetails(db, register))
    } catch (error) {
        return handleError(error)
    }
}