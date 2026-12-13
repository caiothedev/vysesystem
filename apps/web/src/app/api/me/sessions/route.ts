import { NextResponse } from "next/server"
import { getSessionToken, handleError, requireUser } from "@/_lib/api"
import { listActiveSessions, revokeSession } from "@/_lib/session"

export async function GET() {
    try {
        const user = await requireUser()
        return NextResponse.json(await listActiveSessions(await getSessionToken(), user.id))
    } catch (error) {
        return handleError(error)
    }
}

export async function DELETE() {
    try {
        const user = await requireUser()
        const token = await getSessionToken()
        const { verifySessionToken } = await import("@/_lib/session")
        const current = await verifySessionToken(token)
        if (!current?.sid) return NextResponse.json({ success: true })

        const sessions = await listActiveSessions(token, user.id)
        await Promise.all(sessions.filter(session => !session.current).map(session => revokeSession(token, session.id, user.id)))
        return NextResponse.json({ success: true })
    } catch (error) {
        return handleError(error)
    }
}
