import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { POST as createCompany } from "@/app/api/companies/route"
import { PUT as switchCompany } from "@/app/api/me/active-company/route"
import { GET as listProducts } from "@/app/api/products/route"
import { cookieJar } from "./cookies"
import { createProduct, createUser, getRequest, jsonRequest, signIn } from "./helpers"

let userId: string
let firstCompanyId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    userId = user.id
    firstCompanyId = company.id
    await signIn(user.id)
})

describe("POST /api/companies", () => {
    it("cria a empresa com o usuário como proprietário e a deixa ativa", async () => {
        const res = await createCompany(jsonRequest("/api/companies", { name: "Filial Centro", cnpj: "12.345.678/0001-90" }))
        expect(res.status).toBe(201)

        const user = await res.json()
        expect(user.companies).toHaveLength(2)
        const created = user.companies.find((company: { name: string }) => company.name === "Filial Centro")
        expect(created.cnpj).toBe("12345678000190")
        expect(user.activeCompanyId).toBe(created.id)
        expect(user.activeRole).toBe("OWNER")

        const audit = await getDb().auditLog.findFirstOrThrow({ where: { action: "COMPANY_CREATED" } })
        expect(audit.companyId).toBe(created.id)
    })

    it("valida o nome e exige sessão", async () => {
        expect((await createCompany(jsonRequest("/api/companies", { name: " " }))).status).toBe(400)
        cookieJar.clear()
        expect((await createCompany(jsonRequest("/api/companies", { name: "X" }))).status).toBe(401)
    })
})

describe("PUT /api/me/active-company", () => {
    it("troca a empresa e os dados passam a ser os dela", async () => {
        await createProduct(firstCompanyId, 5)
        const created = await (await createCompany(jsonRequest("/api/companies", { name: "Segunda" }))).json()
        expect((await (await listProducts(getRequest("/api/products"))).json()).total).toBe(0)

        const res = await switchCompany(jsonRequest("/api/me/active-company", { companyId: firstCompanyId }, "PUT"))
        expect(res.status).toBe(200)
        expect((await res.json()).activeCompanyId).toBe(firstCompanyId)
        expect((await (await listProducts(getRequest("/api/products"))).json()).total).toBe(1)
        expect(created.activeCompanyId).not.toBe(firstCompanyId)
    })

    it("não troca para empresa da qual não é membro", async () => {
        const other = await createUser({ username: "outro", email: "outro@exemplo.com" })
        const res = await switchCompany(jsonRequest("/api/me/active-company", { companyId: other.company.id }, "PUT"))
        expect(res.status).toBe(404)
        expect((await getDb().user.findUniqueOrThrow({ where: { id: userId } })).activeCompanyId).toBe(firstCompanyId)
    })
})