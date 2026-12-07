import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, requireAccess } from "@/_lib/api"
import { findOpenRegister, getCashRegisterDetails } from "@/_lib/cash"

// Caixa aberto do usuário logado, com os totais; null se não houver
export async function GET() {
    try {
        const ctx = await requireAccess("cash.operate")
        const db = getDb()
        const register = await findOpenRegister(db, ctx)
        return NextResponse.json(register ? await getCashRegisterDetails(db, register) : null)
    } catch (error) {
        return handleError(error)
    }
}