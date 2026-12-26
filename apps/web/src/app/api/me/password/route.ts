import { NextResponse } from "next/server"
import { changePassword } from "@/_lib/auth"
import { handleError, parseBody, requireUser } from "@/_lib/api"
import { changePasswordSchema } from "@/_lib/schemas"
import { SESSION_COOKIE, createSessionToken, recordSession, revokeAllSessionRecords, sessionCookieOptions } from "@/_lib/session"

// Troca a senha e derruba as sessões de todos os dispositivos; este continua logado com um cookie novo
export async function POST(req: Request) {
    try {
        const user = await requireUser()
        const { currentPassword, newPassword } = await parseBody(req, changePasswordSchema)
        const sessionVersion = await changePassword(user.id, currentPassword, newPassword)

        const response = NextResponse.json({ success: true, message: "Senha alterada com sucesso" })
        // A lista de dispositivos também precisa refletir a queda das outras sessões
        await revokeAllSessionRecords(user.id)
        const token = await createSessionToken(user.id, sessionVersion)
        await recordSession(token, req)
        response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions)
        return response
    } catch (error) {
        return handleError(error)
    }
}