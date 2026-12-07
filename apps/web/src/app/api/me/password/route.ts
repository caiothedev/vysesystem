import { NextResponse } from "next/server"
import { changePassword } from "@/_lib/auth"
import { handleError, parseBody, requireUser } from "@/_lib/api"
import { changePasswordSchema } from "@/_lib/schemas"
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/_lib/session"

// Troca a senha e derruba as sessões de todos os dispositivos; este continua logado com um cookie novo
export async function POST(req: Request) {
    try {
        const user = await requireUser()
        const { currentPassword, newPassword } = await parseBody(req, changePasswordSchema)
        const sessionVersion = await changePassword(user.id, currentPassword, newPassword)

        const response = NextResponse.json({ success: true, message: "Senha alterada com sucesso" })
        response.cookies.set(SESSION_COOKIE, await createSessionToken(user.id, sessionVersion), sessionCookieOptions)
        return response
    } catch (error) {
        return handleError(error)
    }
}