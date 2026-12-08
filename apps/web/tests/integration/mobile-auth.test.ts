import { describe, expect, it } from "vitest"
import { POST as logout } from "@/app/api/auth/logout/route"
import { POST as tokenLogin } from "@/app/api/auth/token/route"
import { GET as me } from "@/app/api/me/route"
import { GET as listSales } from "@/app/api/sales/route"
import { headerJar } from "./cookies"
import { createUser, getRequest, jsonRequest } from "./helpers"

// Login do app mobile: token no corpo, enviado depois em Authorization: Bearer

async function getToken(password = "senha-antiga-123") {
    const res = await tokenLogin(jsonRequest("/api/auth/token", { username: "Teste", password }))
    return { res, body: await res.json() }
}

describe("POST /api/auth/token", () => {
    it("devolve o token e o usuário, sem gravar cookie", async () => {
        await createUser()
        const { res, body } = await getToken()

        expect(res.status).toBe(200)
        expect(res.headers.get("set-cookie")).toBeNull()
        expect(typeof body.token).toBe("string")
        expect(body.user.username).toBe("teste")
        expect(body.user.password).toBeUndefined()
        expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now())
    })

    it("recusa senha errada", async () => {
        await createUser()
        expect((await getToken("errada-123456")).res.status).toBe(401)
    })
})

describe("Authorization: Bearer", () => {
    it("autentica as rotas e o logout invalida o token", async () => {
        await createUser()
        const { body } = await getToken()
        headerJar.set("authorization", `Bearer ${body.token}`)

        expect((await me()).status).toBe(200)
        expect((await listSales(getRequest("/api/sales"))).status).toBe(200)

        await logout()
        expect((await me()).status).toBe(401)
        expect((await listSales(getRequest("/api/sales"))).status).toBe(401)
    })

    it("ignora esquemas que não são Bearer e tokens inválidos", async () => {
        await createUser()
        const { body } = await getToken()

        headerJar.set("authorization", `Basic ${body.token}`)
        expect((await me()).status).toBe(401)

        headerJar.set("authorization", "Bearer token-falso")
        expect((await listSales(getRequest("/api/sales"))).status).toBe(401)
        expect((await logout()).status).toBe(200)
    })
})