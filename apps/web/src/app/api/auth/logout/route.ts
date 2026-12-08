import { NextResponse } from "next/server"
import { getSessionToken } from "@/_lib/api"
import { revokeSessions } from "@/_lib/auth"
import { SESSION_COOKIE } from "@/_lib/session"

export async function POST() {
    try {
        await revokeSessions(await getSessionToken())
    } catch (error) {
        // Mesmo se o banco falhar, o cookie é apagado e o usuário sai
        console.error("[LOGOUT]", error)
    }

    const response = NextResponse.json({ success: true })
    response.cookies.delete(SESSION_COOKIE)

    return response
}