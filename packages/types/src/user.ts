import type { Company } from "./companys"
import type { MemberRole } from "./members"

export type User = {
    id: string
    name: string
    username: string
    email: string
    image?: string
    password: string
    companies: Company[]
    activeCompanyId: string | null
    activeRole: MemberRole | null
    sessionVersion?: number
}

export type PublicUser = Omit<User, "password">

export type ActiveSession = {
    id: string
    deviceName: string
    platform: string
    ipAddress?: string
    current: boolean
    lastUsedAt: string
    createdAt: string
    expiresAt: string
}