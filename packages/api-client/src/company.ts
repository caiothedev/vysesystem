import { Company, Member, MemberRole, PublicUser } from "@vysesystem/types"
import type { AddMemberInput, CompanyInput, CreateCompanyInput } from "@vysesystem/schemas"
import { request } from "./http"

export function updateActiveCompany(data: Partial<CompanyInput>) {
    return request<Company>("/api/company", {
        method: "PATCH",
        body: JSON.stringify(data),
    })
}

export function getMembers() {
    return request<Member[]>("/api/company/members")
}

export function addMember(data: AddMemberInput) {
    return request<Member>("/api/company/members", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function updateMemberRole(userId: string, role: MemberRole) {
    return request<Member>(`/api/company/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
    })
}

export function removeMember(userId: string) {
    return request<null>(`/api/company/members/${userId}`, { method: "DELETE" })
}

export function createCompany(data: CreateCompanyInput) {
    return request<PublicUser>("/api/companies", {
        method: "POST",
        body: JSON.stringify(data),
    })
}

export function switchCompany(companyId: string) {
    return request<PublicUser>("/api/me/active-company", {
        method: "PUT",
        body: JSON.stringify({ companyId }),
    })
}