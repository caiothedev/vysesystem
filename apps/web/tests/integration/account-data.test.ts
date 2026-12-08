import { beforeEach, describe, expect, it } from "vitest"
import { GET as exportData } from "@/app/api/me/export/route"
import { POST as createSale } from "@/app/api/sales/route"
import { cookieJar } from "./cookies"
import { addMember, createProduct, createUser, jsonRequest, signIn } from "./helpers"

let companyId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("GET /api/me/export", () => {
    it("exporta perfil, vínculos e os dados das empresas em que é proprietário", async () => {
        const product = await createProduct(companyId, 10, 7)
        await createSale(jsonRequest("/api/sales", { items: [{ productId: product.id, quantity: 2 }], paymentMethod: "PIX" }))

        const res = await exportData()
        expect(res.status).toBe(200)
        expect(res.headers.get("Content-Disposition")).toMatch(/attachment; filename="vysesystem-teste-/)

        const data = await res.json()
        expect(data.profile).toMatchObject({ username: "teste", email: "teste@exemplo.com" })
        expect(data.profile.password).toBeUndefined()
        expect(data.memberships).toEqual([expect.objectContaining({ companyId, role: "OWNER" })])
        expect(data.ownedCompanies).toHaveLength(1)
        expect(data.ownedCompanies[0].products).toHaveLength(1)
        expect(data.ownedCompanies[0].sales[0]).toMatchObject({ total: 14, payments: [{ method: "PIX", amount: 14 }] })
    })

    it("de empresas em que não é proprietário, só o vínculo", async () => {
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)

        const data = await (await exportData()).json()
        expect(data.memberships).toEqual([expect.objectContaining({ companyId, role: "CASHIER" })])
        expect(data.ownedCompanies).toEqual([])
    })

    it("exige sessão", async () => {
        cookieJar.clear()
        expect((await exportData()).status).toBe(401)
    })
})