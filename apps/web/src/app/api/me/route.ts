import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { deleteAccount, getUserFromSession, updateProfile } from "@/_lib/auth"
import { handleError, parseBody, requireUser } from "@/_lib/api"
import { deleteAccountSchema, updateProfileSchema } from "@/_lib/schemas"
import { SESSION_COOKIE } from "@/_lib/session"

export async function GET() {
    try {
        const cookieStore = await cookies()
        const user = await getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value)

        if (!user) {
            const response = NextResponse.json({ message: "Não autenticado" }, { status: 401 })
            response.cookies.delete(SESSION_COOKIE)
            return response
        }

        return NextResponse.json(user)
    } catch (error) {
        return handleError(error)
    }
}

export async function PATCH(req: Request) {
    try {
        const user = await requireUser()
        const data = await parseBody(req, updateProfileSchema)
        return NextResponse.json(await updateProfile(user.id, data))
    } catch (error) {
        return handleError(error)
    }
}

export async function DELETE(req: Request) {
    try {
        const user = await requireUser()
        const { password } = await parseBody(req, deleteAccountSchema)
        await deleteAccount(user.id, password)

        const response = new NextResponse(null, { status: 204 })
        response.cookies.delete(SESSION_COOKIE)
        return response
    } catch (error) {
        return handleError(error)
    }
}