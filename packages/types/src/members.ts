export type MemberRole = "OWNER" | "MANAGER" | "CASHIER"

export type Member = {
    userId: string
    name: string
    username: string
    email: string
    role: MemberRole
    joinedAt: string
}