import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { POST as closeRegister } from "@/app/api/cash-registers/[id]/close/route"
import { POST as moveCash } from "@/app/api/cash-registers/[id]/movements/route"
import { GET as currentRegister } from "@/app/api/cash-registers/current/route"
import { POST as openRegister } from "@/app/api/cash-registers/route"
import { DELETE as removeMember, PATCH as updateMember } from "@/app/api/company/members/[userId]/route"
import { GET as listMembers, POST as addMemberRoute } from "@/app/api/company/members/route"
import { GET as listEmployees } from "@/app/api/employees/route"
import { DELETE as deleteProduct, PATCH as updateProduct } from "@/app/api/products/[id]/route"
import { POST as adjustStock } from "@/app/api/products/[id]/stock/route"
import { PATCH as updatePurchase } from "@/app/api/purchases/[id]/route"
import { POST as createPurchase } from "@/app/api/purchases/route"
import { POST as createSale } from "@/app/api/sales/route"
import { addMember, createProduct, createUser, emptyRequest, getRequest, jsonRequest, routeParams, signIn, stockOf } from "./helpers"

let companyId: string
let ownerId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    ownerId = user.id
    await signIn(user.id)
})

async function signInAs(role: "MANAGER" | "CASHIER") {
    const member = await addMember(companyId, role)
    await signIn(member.id)
    return member
}

describe("ajuste de estoque", () => {
    it("soma ou retira, grava a movimentação e a auditoria", async () => {
        const product = await createProduct(companyId, 10)

        const res = await adjustStock(jsonRequest(`/api/products/${product.id}/stock`, { quantity: -4, reason: "Avaria" }), routeParams(product.id))
        expect(res.status).toBe(200)
        expect(await stockOf(product.id)).toBe(6)

        const movement = await getDb().stockMovement.findFirstOrThrow({ where: { productId: product.id } })
        expect([movement.type, Number(movement.quantity), Number(movement.balanceAfter), movement.reason]).toEqual(["ADJUSTMENT", -4, 6, "Avaria"])
        expect((await getDb().auditLog.findFirstOrThrow()).action).toBe("STOCK_ADJUSTED")
    })

    it("não deixa o estoque negativo", async () => {
        const product = await createProduct(companyId, 2)
        const res = await adjustStock(jsonRequest(`/api/products/${product.id}/stock`, { quantity: -3, reason: "Avaria" }), routeParams(product.id))
        expect(res.status).toBe(409)
        expect(await stockOf(product.id)).toBe(2)
    })

    it("caixa não ajusta estoque", async () => {
        const product = await createProduct(companyId, 2)
        await signInAs("CASHIER")
        const res = await adjustStock(jsonRequest(`/api/products/${product.id}/stock`, { quantity: 5, reason: "Inventário" }), routeParams(product.id))
        expect(res.status).toBe(403)
    })

    it("editar o produto não muda o estoque", async () => {
        const product = await createProduct(companyId, 5)
        const res = await updateProduct(jsonRequest(`/api/products/${product.id}`, { name: "Novo nome", quantityInStock: 99 }, "PATCH"), routeParams(product.id))
        expect(res.status).toBe(200)
        expect((await res.json()).name).toBe("Novo nome")
        expect(await stockOf(product.id)).toBe(5)
    })

    it("excluir produto registra na auditoria", async () => {
        const product = await createProduct(companyId, 5)
        expect((await deleteProduct(emptyRequest(`/api/products/${product.id}`, "DELETE"), routeParams(product.id))).status).toBe(204)
        expect((await getDb().auditLog.findFirstOrThrow()).action).toBe("PRODUCT_DELETED")
    })
})

describe("entradas de mercadoria", () => {
    async function supplier() {
        return getDb().supplier.create({ data: { companyId, name: "Fornecedor" } })
    }

    function postPurchase(body: object) {
        return createPurchase(jsonRequest("/api/purchases", body))
    }

    it("soma ao estoque, atualiza o custo e numera por empresa", async () => {
        const product = await createProduct(companyId, 1)
        const { id: supplierId } = await supplier()

        const first = await postPurchase({ supplierId, items: [{ productId: product.id, quantity: 10, unitCost: 2.5 }] })
        expect(first.status).toBe(201)
        const purchase = await first.json()
        expect(purchase.number).toBe(1)
        expect(purchase.total).toBe(25)
        expect(await stockOf(product.id)).toBe(11)
        expect(Number((await getDb().product.findUniqueOrThrow({ where: { id: product.id } })).unitCost)).toBe(2.5)

        const second = await (await postPurchase({ supplierId, items: [{ productId: product.id, quantity: 1, unitCost: 3 }], updateCost: false })).json()
        expect(second.number).toBe(2)
        expect(Number((await getDb().product.findUniqueOrThrow({ where: { id: product.id } })).unitCost)).toBe(2.5)
    })

    it("cancelar retira do estoque o que a entrada somou, uma vez só", async () => {
        const product = await createProduct(companyId, 0)
        const { id: supplierId } = await supplier()
        const purchase = await (await postPurchase({ supplierId, items: [{ productId: product.id, quantity: 4, unitCost: 1 }] })).json()

        const cancel = () => updatePurchase(jsonRequest(`/api/purchases/${purchase.id}`, { status: "CANCELLED" }, "PATCH"), routeParams(purchase.id))
        expect((await cancel()).status).toBe(200)
        expect(await stockOf(product.id)).toBe(0)
        expect((await cancel()).status).toBe(409)
        expect(await stockOf(product.id)).toBe(0)
    })

    it("recusa cancelar se parte já foi vendida", async () => {
        const product = await createProduct(companyId, 0)
        const { id: supplierId } = await supplier()
        const purchase = await (await postPurchase({ supplierId, items: [{ productId: product.id, quantity: 4, unitCost: 1 }] })).json()
        await createSale(jsonRequest("/api/sales", { paymentMethod: "PIX", items: [{ productId: product.id, quantity: 2 }] }))

        const res = await updatePurchase(jsonRequest(`/api/purchases/${purchase.id}`, { status: "CANCELLED" }, "PATCH"), routeParams(purchase.id))
        expect(res.status).toBe(409)
        expect((await getDb().purchase.findUniqueOrThrow({ where: { id: purchase.id } })).status).toBe("RECEIVED")
    })

    it("caixa não lança entradas", async () => {
        const product = await createProduct(companyId, 0)
        const { id: supplierId } = await supplier()
        await signInAs("CASHIER")
        expect((await postPurchase({ supplierId, items: [{ productId: product.id, quantity: 1, unitCost: 1 }] })).status).toBe(403)
    })
})

describe("caixa", () => {
    function open(openingAmount = 100) {
        return openRegister(jsonRequest("/api/cash-registers", { openingAmount }))
    }

    it("abre um caixa por usuário e as vendas em dinheiro entram no esperado", async () => {
        const res = await open(100)
        expect(res.status).toBe(201)
        const register = await res.json()
        expect(register.number).toBe(1)
        expect((await open()).status).toBe(409)

        const product = await createProduct(companyId, 10, 25)
        const sale = await (await createSale(jsonRequest("/api/sales", { paymentMethod: "MONEY", items: [{ productId: product.id, quantity: 2 }] }))).json()
        expect(sale.cashRegisterId).toBe(register.id)
        await createSale(jsonRequest("/api/sales", { paymentMethod: "PIX", items: [{ productId: product.id, quantity: 1 }] }))

        const current = await (await currentRegister()).json()
        expect(current.summary.salesCount).toBe(2)
        expect(current.summary.salesTotal).toBe(75)
        expect(current.summary.expectedCash).toBe(150)
    })

    it("sangria não passa do dinheiro na gaveta; o fechamento grava a diferença", async () => {
        const register = await (await open(50)).json()
        const move = (body: object) => moveCash(jsonRequest(`/api/cash-registers/${register.id}/movements`, body), routeParams(register.id))

        expect((await move({ type: "WITHDRAWAL", amount: 60, reason: "Troco" })).status).toBe(409)
        expect((await move({ type: "DEPOSIT", amount: 20, reason: "Troco" })).status).toBe(201)
        expect((await move({ type: "WITHDRAWAL", amount: 60, reason: "Depósito no banco" })).status).toBe(201)

        const res = await closeRegister(jsonRequest(`/api/cash-registers/${register.id}/close`, { closingAmount: 8 }), routeParams(register.id))
        expect(res.status).toBe(200)
        const closed = await res.json()
        expect(closed.status).toBe("CLOSED")
        expect(closed.expectedAmount).toBe(10)
        expect(closed.difference).toBe(-2)
        expect((await getDb().auditLog.findFirstOrThrow()).action).toBe("CASH_REGISTER_CLOSED")

        // Depois de fechado, a venda não entra mais nele e dá para abrir outro
        const product = await createProduct(companyId, 10)
        const sale = await (await createSale(jsonRequest("/api/sales", { paymentMethod: "MONEY", items: [{ productId: product.id, quantity: 1 }] }))).json()
        expect(sale.cashRegisterId).toBeUndefined()
        expect((await (await open()).json()).number).toBe(2)
    })

    it("caixa não mexe no caixa de outro usuário", async () => {
        const register = await (await open()).json()
        await signInAs("CASHIER")
        const res = await closeRegister(jsonRequest(`/api/cash-registers/${register.id}/close`, { closingAmount: 100 }), routeParams(register.id))
        expect(res.status).toBe(404)
    })
})

describe("membros e papéis", () => {
    it("o proprietário adiciona, altera e remove membros", async () => {
        await createUser({ username: "maria", email: "maria@exemplo.com" })
        await signIn(ownerId)

        const added = await addMemberRoute(jsonRequest("/api/company/members", { username: "Maria", role: "CASHIER" }))
        expect(added.status).toBe(201)
        const member = await added.json()
        expect(member.role).toBe("CASHIER")
        expect((await addMemberRoute(jsonRequest("/api/company/members", { username: "maria", role: "CASHIER" }))).status).toBe(409)

        const updated = await updateMember(jsonRequest(`/api/company/members/${member.userId}`, { role: "MANAGER" }, "PATCH"), { params: Promise.resolve({ userId: member.userId }) })
        expect((await updated.json()).role).toBe("MANAGER")

        expect((await removeMember(emptyRequest(`/api/company/members/${member.userId}`, "DELETE"), { params: Promise.resolve({ userId: member.userId }) })).status).toBe(204)
        expect((await (await listMembers()).json()).map((m: { userId: string }) => m.userId)).toEqual([ownerId])

        const actions = (await getDb().auditLog.findMany({ orderBy: { createdAt: "asc" } })).map(log => log.action)
        expect(actions).toEqual(["MEMBER_ADDED", "MEMBER_ROLE_CHANGED", "MEMBER_REMOVED"])
    })

    it("a empresa nunca fica sem proprietário", async () => {
        const params = { params: Promise.resolve({ userId: ownerId }) }
        expect((await updateMember(jsonRequest(`/api/company/members/${ownerId}`, { role: "MANAGER" }, "PATCH"), params)).status).toBe(409)
        expect((await removeMember(emptyRequest(`/api/company/members/${ownerId}`, "DELETE"), params)).status).toBe(409)
    })

    it("gerente não gerencia membros", async () => {
        await signInAs("MANAGER")
        expect((await listMembers()).status).toBe(403)
    })
})

describe("colaboradores", () => {
    it("o salário só aparece para quem tem employees.salary", async () => {
        await getDb().employee.create({ data: { companyId, name: "Ana", email: "ana@exemplo.com", salary: 2500, role: "Caixa", hireDate: new Date() } })

        const asOwner = await (await listEmployees(getRequest("/api/employees"))).json()
        expect(asOwner.items[0].salary).toBe(2500)

        await signInAs("CASHIER")
        const asCashier = await (await listEmployees(getRequest("/api/employees"))).json()
        expect(asCashier.items[0].salary).toBeUndefined()
    })
})