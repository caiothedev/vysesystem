import { NextResponse } from "next/server"
import { loginUser } from "@/_lib/auth"
import { handleError, parseBody } from "@/_lib/api"
import { loginSchema } from "@/_lib/schemas"
import { SESSION_MAX_AGE, createSessionToken, recordSession } from "@/_lib/session"

// Login para apps nativos (mobile): devolve o token no corpo em vez de gravar um cookie. O app guarda o token no
// armazenamento seguro do sistema e o envia em Authorization: Bearer. É o mesmo token assinado do cookie, então
// logout e troca de senha (que incrementam sessionVersion) também o invalidam
export async function POST(req: Request) {
    try {
        const { username, password } = await parseBody(req, loginSchema)
        const user = await loginUser(username, password)
        const token = await createSessionToken(user.id, user.sessionVersion ?? 0)
        await recordSession(token, req)
        const expiresAt = new Date(Date.now() + SESSION_MAX_AGE * 1000).toISOString()

        return NextResponse.json({ token, expiresAt, user }, { headers: { "Cache-Control": "no-store" } })
    } catch (error) {
        return handleError(error)
    }
}