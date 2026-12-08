import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { GET as listEmployees } from "@/app/api/employees/route"
import { GET as listSuppliers, POST as createSupplier } from "@/app/api/suppliers/route"
import { addMember, createUser, getRequest, jsonRequest, signIn } from "./helpers"

type Page = { items: Record<string, unknown>[], total: number }

async function json(res: Response): Promise<Page> {
    expect(res.status).toBe(200)
    return res.json() as Promise<Page>
}

let companyId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("GET /api/employees", () => {
    beforeEach(async () => {
        await getDb().employee.createMany({
            data: [
                { companyId, name: "Ana", email: "ana@x.com", role: "Vendedora", salary: 1500, hireDate: new Date("2025-01-10"), workShift: "morning" },
                { companyId, name: "Bruno", email: "bruno@x.com", role: "Gerente", salary: 4000, hireDate: new Date("2024-03-01"), workShift: "full" },
                { companyId, name: "Carla", email: "carla@x.com", role: "Vendedora", salary: 2000, hireDate: new Date("2025-06-01"), workShift: "morning" },
                { companyId, name: "Davi", email: "davi@x.com", role: "Estoquista", salary: 1800, hireDate: new Date("2025-02-01") },
            ],
        })
    })

    it("filtra por turno e ignora turno desconhecido", async () => {
        const morning = await json(await listEmployees(getRequest("/api/employees?workShift=morning")))
        expect(morning.items.map(e => e.name)).toEqual(["Ana", "Carla"])

        const unknown = await json(await listEmployees(getRequest("/api/employees?workShift=madrugada")))
        expect(unknown.total).toBe(4)
    })

    it("ordena por salário só para quem pode ver o salário", async () => {
        const manager = await json(await listEmployees(getRequest("/api/employees?sortBy=salary&order=desc")))
        expect(manager.items.map(e => e.name)).toEqual(["Bruno", "Carla", "Davi", "Ana"])

        // Para o caixa, sortBy=salary cai na ordem padrão (nome) e o salário não é enviado
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        const page = await json(await listEmployees(getRequest("/api/employees?sortBy=salary&order=desc")))
        expect(page.items.map(e => e.name)).toEqual(["Davi", "Carla", "Bruno", "Ana"])
        expect(page.items.every(e => e.salary === undefined)).toBe(true)
    })
})

describe("/api/suppliers", () => {
    it("cadastra com CNPJ formatado e busca pelos dígitos", async () => {
        const res = await createSupplier(jsonRequest("/api/suppliers", { name: "Distribuidora Sol", cnpj: "12.345.678/0001-90", email: "", phone: "" }))
        expect(res.status).toBe(201)
        expect(await res.json()).toMatchObject({ name: "Distribuidora Sol", cnpj: "12345678000190" })

        const found = await json(await listSuppliers(getRequest("/api/suppliers?q=5678000")))
        expect(found.items.map(s => s.name)).toEqual(["Distribuidora Sol"])
    })

    it("não deixa o caixa ver fornecedores", async () => {
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        const res = await listSuppliers(getRequest("/api/suppliers"))
        expect(res.status).toBe(403)
    })
})