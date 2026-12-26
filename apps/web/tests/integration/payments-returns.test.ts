import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { GET as currentRegister } from "@/app/api/cash-registers/current/route"
import { POST as openRegister } from "@/app/api/cash-registers/route"
import { POST as createReturn } from "@/app/api/sales/[id]/returns/route"
import { PATCH as updateSale } from "@/app/api/sales/[id]/route"
import { GET as salesReport } from "@/app/api/sales/report/route"
import { POST as createSale } from "@/app/api/sales/route"
import { addMember, createProduct, createUser, getRequest, jsonRequest, routeParams, signIn, stockOf } from "./helpers"

let companyId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

async function sell(body: object) {
    const res = await createSale(jsonRequest("/api/sales", body))
    return { res, sale: await res.json() }
}

function returnItems(id: string, body: object) {
    return createReturn(jsonRequest(`/api/sales/${id}/returns`, body), routeParams(id))
}

describe("pagamento dividido", () => {
    it("grava cada forma, o troco e a forma principal", async () => {
        const product = await createProduct(companyId, 10, 25)
        const { res, sale } = await sell({
            items: [{ productId: product.id, quantity: 4 }],
            payments: [{ method: "CREDIT_CARD", amount: 60 }, { method: "MONEY", amount: 50 }],
        })

        expect(res.status).toBe(201)
        expect(sale.total).toBe(100)
        expect(sale.change).toBe(10)
        expect(sale.paymentMethod).toBe("CREDIT_CARD")
        expect(sale.payments).toEqual([{ method: "CREDIT_CARD", amount: 60 }, { method: "MONEY", amount: 40 }])
    })

    it("só com paymentMethod continua funcionando (um pagamento no total)", async () => {
        const product = await createProduct(companyId, 10, 5)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 2 }], paymentMethod: "PIX" })
        expect(sale.payments).toEqual([{ method: "PIX", amount: 10 }])
    })

    it("recusa pagamento que não cobre o total sem criar a venda", async () => {
        const product = await createProduct(companyId, 10, 25)
        const { res } = await sell({ items: [{ productId: product.id, quantity: 4 }], payments: [{ method: "PIX", amount: 50 }] })
        expect(res.status).toBe(400)
        expect(await getDb().sale.count()).toBe(0)
        expect(await stockOf(product.id)).toBe(10)
    })

    it("o caixa soma cada forma pelo valor aplicado e o esperado usa o dinheiro sem troco", async () => {
        await openRegister(jsonRequest("/api/cash-registers", { openingAmount: 100 }))
        const product = await createProduct(companyId, 10, 25)
        await sell({
            items: [{ productId: product.id, quantity: 4 }],
            payments: [{ method: "CREDIT_CARD", amount: 60 }, { method: "MONEY", amount: 50 }],
        })

        const register = await (await currentRegister()).json()
        expect(register.summary.salesByPaymentMethod).toEqual({ CREDIT_CARD: 60, MONEY: 40 })
        expect(register.summary.salesTotal).toBe(100)
        expect(register.summary.salesCount).toBe(1)
        expect(register.summary.expectedCash).toBe(140)
    })
})

describe("POST /api/sales/[id]/returns", () => {
    it("devolve parte dos itens: estoque volta, desconto é rateado e o caixa desconta o reembolso", async () => {
        await openRegister(jsonRequest("/api/cash-registers", { openingAmount: 0 }))
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 5 }], discount: 10, paymentMethod: "MONEY" })
        expect(await stockOf(product.id)).toBe(5)

        const res = await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 2 }], refundMethod: "MONEY", reason: "Produto avariado" })
        expect(res.status).toBe(201)

        const updated = await res.json()
        expect(updated.refundedTotal).toBe(16) // 2 x 10, com 20% de desconto
        expect(updated.items[0].returnedQuantity).toBe(2)
        expect(updated.returns).toHaveLength(1)
        expect(await stockOf(product.id)).toBe(7)

        const movement = await getDb().stockMovement.findFirstOrThrow({ where: { type: "SALE_RETURN" } })
        expect([Number(movement.quantity), Number(movement.balanceAfter)]).toEqual([2, 7])

        const register = await (await currentRegister()).json()
        expect(register.summary.refundsTotal).toBe(16)
        expect(register.summary.expectedCash).toBe(24)

        const audit = await getDb().auditLog.findFirstOrThrow({ where: { action: "SALE_RETURNED" } })
        expect(audit.entityId).toBe(sale.id)
    })

    it("recusa devolver mais do que sobrou", async () => {
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 2 }], paymentMethod: "PIX" })
        const itemId = sale.items[0].id

        expect((await returnItems(sale.id, { items: [{ saleItemId: itemId, quantity: 2 }], refundMethod: "PIX", reason: "Troca" })).status).toBe(201)
        expect((await returnItems(sale.id, { items: [{ saleItemId: itemId, quantity: 1 }], refundMethod: "PIX", reason: "Troca" })).status).toBe(400)
        expect(await stockOf(product.id)).toBe(10)
    })

    it("recusa venda pendente e venda de outra empresa", async () => {
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: "PIX", status: "PENDING" })
        expect((await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 1 }], refundMethod: "PIX", reason: "x" })).status).toBe(409)

        const other = await createUser({ username: "outro", email: "outro@exemplo.com" })
        await signIn(other.user.id)
        expect((await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 1 }], refundMethod: "PIX", reason: "x" })).status).toBe(404)
    })

    it("caixa não pode devolver", async () => {
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: "PIX" })
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        expect((await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 1 }], refundMethod: "PIX", reason: "x" })).status).toBe(403)
    })

    it("venda com devolução não pode ser cancelada", async () => {
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 2 }], paymentMethod: "PIX" })
        await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 1 }], refundMethod: "PIX", reason: "x" })

        const res = await updateSale(jsonRequest(`/api/sales/${sale.id}`, { status: "CANCELLED" }, "PATCH"), routeParams(sale.id))
        expect(res.status).toBe(409)
        expect(await stockOf(product.id)).toBe(9)
    })

    it("o relatório mostra a receita líquida das devoluções", async () => {
        const product = await createProduct(companyId, 10, 10)
        const { sale } = await sell({ items: [{ productId: product.id, quantity: 3 }], paymentMethod: "PIX" })
        await returnItems(sale.id, { items: [{ saleItemId: sale.items[0].id, quantity: 1 }], refundMethod: "PIX", reason: "x" })

        const start = new Date(Date.now() - 60_000).toISOString()
        const res = await salesReport(getRequest(`/api/sales/report?todayStart=${start}&weekStart=${start}&monthStart=${start}`))
        const report = await res.json()
        expect(report.summary.today.revenue).toBe(20)
        expect(report.paymentMethods).toEqual([{ method: "PIX", revenue: 20, count: 1 }])
        expect(report.topProducts[0]).toMatchObject({ count: 2, value: 20 })
    })
})