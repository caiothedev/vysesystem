import { NextResponse } from "next/server"
import { handleError, requireUser } from "@/_lib/api"
import { revokeSession } from "@/_lib/session"

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const user = await requireUser()
        const { id } = await context.params
        await revokeSession(undefined, id, user.id)
        return NextResponse.json({ success: true })
    } catch (error) {
        return handleError(error)
    }
}
