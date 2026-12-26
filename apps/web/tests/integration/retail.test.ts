import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { PATCH as updateCompany } from "@/app/api/company/route"
import { PATCH as updateProduct } from "@/app/api/products/[id]/route"
import { POST as adjustStock } from "@/app/api/products/[id]/stock/route"
import { GET as listProducts, POST as createProductRoute } from "@/app/api/products/route"
import { POST as returnSale } from "@/app/api/sales/[id]/returns/route"
import { POST as createSale } from "@/app/api/sales/route"
import { addMember, createProduct, createUser, getRequest, jsonRequest, routeParams, signIn, stockOf } from "./helpers"

let companyId: string
const EAN = "7891000100103"

const postSale = (body: object) => createSale(jsonRequest("/api/sales", { paymentMethod: "PIX", ...body }))
const patchCompany = (body: object) => updateCompany(jsonRequest("/api/company", body, "PATCH"))
const search = async (query: string) => (await listProducts(getRequest(`/api/products?${query}`))).json()

async function weighed(stock = 10, price = 39.9) {
    const product = await createProduct(companyId, stock, price)
    return getDb().product.update({ where: { id: product.id }, data: { unit: "KG" } })
}

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("idempotência da venda", () => {
    it("repetir a chave devolve a mesma venda e baixa o estoque uma vez", async () => {
        const product = await createProduct(companyId, 10)
        const body = { items: [{ productId: product.id, quantity: 2 }], idempotencyKey: randomUUID() }

        const first = await postSale(body)
        const second = await postSale(body)
        expect([first.status, second.status]).toEqual([201, 200])
        expect((await second.json()).id).toBe((await first.json()).id)
        expect(await getDb().sale.count()).toBe(1)
        expect(await stockOf(product.id)).toBe(8)
    })

    it("requisições simultâneas com a mesma chave criam uma venda só", async () => {
        const product = await createProduct(companyId, 10)
        const body = { items: [{ productId: product.id, quantity: 1 }], idempotencyKey: randomUUID() }

        const results = await Promise.all(Array.from({ length: 5 }, () => postSale(body)))
        expect(results.map(res => res.status).sort()).toEqual([200, 200, 200, 200, 201])
        expect(await getDb().sale.count()).toBe(1)
        expect(await stockOf(product.id)).toBe(9)
    })

    it("recusa a mesma chave com outro conteúdo", async () => {
        const product = await createProduct(companyId, 10)
        const idempotencyKey = randomUUID()
        await postSale({ items: [{ productId: product.id, quantity: 1 }], idempotencyKey })
        expect((await postSale({ items: [{ productId: product.id, quantity: 3 }], idempotencyKey })).status).toBe(409)
    })

    it("a chave vale por empresa", async () => {
        const idempotencyKey = randomUUID()
        const product = await createProduct(companyId, 10)
        await postSale({ items: [{ productId: product.id, quantity: 1 }], idempotencyKey })

        const other = await createUser({ username: "outro", email: "outro@exemplo.com" })
        await signIn(other.user.id)
        const foreign = await createProduct(other.company.id, 10)
        expect((await postSale({ items: [{ productId: foreign.id, quantity: 1 }], idempotencyKey })).status).toBe(201)
    })
})

describe("código de barras", () => {
    it("encontra o produto pelo EAN-13 e aceita UPC-A com ou sem o zero", async () => {
        const product = await createProduct(companyId, 1)
        await updateProduct(jsonRequest(`/api/products/${product.id}`, { barcode: EAN }, "PATCH"), routeParams(product.id))
        expect((await search(`q=${EAN}`)).items[0].id).toBe(product.id)

        await updateProduct(jsonRequest(`/api/products/${product.id}`, { barcode: "036000291452" }, "PATCH"), routeParams(product.id))
        expect((await search("q=0036000291452")).items[0].id).toBe(product.id)
    })

    it("recusa dígito verificador errado e código de barras repetido", async () => {
        const base = { name: "Café", finalPrice: 10, unitCost: 5 }
        const post = (body: object) => createProductRoute(jsonRequest("/api/products", { ...base, ...body }))
        expect((await post({ barcode: "7891000100104" })).status).toBe(400)
        expect((await post({ barcode: EAN })).status).toBe(201)

        const repeated = await post({ barcode: EAN })
        expect(repeated.status).toBe(409)
        expect((await repeated.json()).message).toContain("código de barras")

        // Sem código de barras, quantos quiser
        expect((await post({ barcode: "" })).status).toBe(201)
        expect((await post({ barcode: "" })).status).toBe(201)
    })
})

describe("limite de desconto", () => {
    it("vale para todos os papéis e é definido nas configurações da empresa", async () => {
        const product = await createProduct(companyId, 100, 100)
        const sell = (discount: number) => postSale({ items: [{ productId: product.id, quantity: 1 }], discount })

        // Padrão: 50%
        expect((await sell(50)).status).toBe(201)
        expect((await sell(50.01)).status).toBe(400)

        expect((await patchCompany({ maxDiscountPercent: 10 })).status).toBe(200)
        expect((await sell(10.01)).status).toBe(400)

        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        expect((await sell(10)).status).toBe(201)
        const refused = await sell(11)
        expect(refused.status).toBe(400)
        expect((await refused.json()).message).toContain("10%")

        // O operador não muda o próprio limite
        expect((await patchCompany({ maxDiscountPercent: 50 })).status).toBe(403)
    })

    it("não passa de 50% e registra a mudança na auditoria", async () => {
        expect((await patchCompany({ maxDiscountPercent: 51 })).status).toBe(400)
        expect((await patchCompany({ maxDiscountPercent: -1 })).status).toBe(400)
        await patchCompany({ maxDiscountPercent: 0 })
        expect(await getDb().auditLog.count({ where: { action: "DISCOUNT_LIMIT_CHANGED" } })).toBe(1)

        const product = await createProduct(companyId, 10)
        expect((await postSale({ items: [{ productId: product.id, quantity: 1 }], discount: 0.01 })).status).toBe(400)
        expect((await postSale({ items: [{ productId: product.id, quantity: 1 }] })).status).toBe(201)
    })
})

describe("venda fracionada", () => {
    it("vende por peso com 3 casas, arredonda em centavos e devolve em partes", async () => {
        const product = await weighed(10, 10.5)
        const sale = await (await postSale({ items: [{ productId: product.id, quantity: 0.35 }] })).json()
        expect(sale.total).toBe(3.68)
        expect(sale.items[0]).toMatchObject({ quantity: 0.35, unit: "KG" })
        expect(await stockOf(product.id)).toBe(9.65)

        const giveBack = (quantity: number) => returnSale(jsonRequest(`/api/sales/${sale.id}/returns`, {
            items: [{ saleItemId: sale.items[0].id, quantity }], refundMethod: "PIX", reason: "Sobrou",
        }), routeParams(sale.id))
        expect((await giveBack(0.1)).status).toBe(201)
        expect((await giveBack(0.251)).status).toBe(400)
        const done = await (await giveBack(0.25)).json()
        expect(done.refundedTotal).toBe(3.68)
        expect(await stockOf(product.id)).toBe(10)
    })

    it("recusa fração em produto vendido por unidade e mais de 3 casas", async () => {
        const unit = await createProduct(companyId, 10)
        const kilo = await weighed()
        expect((await postSale({ items: [{ productId: unit.id, quantity: 1.5 }] })).status).toBe(400)
        expect((await postSale({ items: [{ productId: kilo.id, quantity: 0.1234 }] })).status).toBe(400)
        expect(await stockOf(unit.id)).toBe(10)
    })

    it("não deixa um produto por unidade com estoque quebrado", async () => {
        const unit = await createProduct(companyId, 10)
        const adjust = (id: string, quantity: number) => adjustStock(jsonRequest(`/api/products/${id}/stock`, { quantity, reason: "Teste" }), routeParams(id))
        expect((await adjust(unit.id, 0.5)).status).toBe(400)

        const kilo = await weighed()
        expect((await adjust(kilo.id, -0.5)).status).toBe(200)
        const toUnit = await updateProduct(jsonRequest(`/api/products/${kilo.id}`, { unit: "UN" }, "PATCH"), routeParams(kilo.id))
        expect(toUnit.status).toBe(409)
    })
})

describe("estoque mínimo", () => {
    it("lista só o que está no mínimo ou abaixo, ignorando produtos sem mínimo", async () => {
        const [low, equal, high, none] = [await createProduct(companyId, 2), await createProduct(companyId, 5), await createProduct(companyId, 6), await createProduct(companyId, 0)]
        for (const product of [low, equal, high]) await getDb().product.update({ where: { id: product.id }, data: { minStock: 5 } })

        const page = await search("lowStock=true")
        expect(page.total).toBe(2)
        expect(page.items.map((item: { id: string }) => item.id).sort()).toEqual([low.id, equal.id].sort())
        expect((await search("")).items).toHaveLength([low, equal, high, none].length)
    })
})

describe("venda offline", () => {
    const offline = (createdAt = new Date(), company = companyId) => ({ createdAt: createdAt.toISOString(), companyId: company })

    it("grava a data em que foi feita e não duplica no reenvio", async () => {
        const product = await createProduct(companyId, 10)
        const madeAt = new Date(Date.now() - 3 * 60 * 60 * 1000)
        const body = { items: [{ productId: product.id, quantity: 1, unitPrice: 10 }], idempotencyKey: randomUUID(), offline: offline(madeAt) }

        const sale = await (await postSale(body)).json()
        expect(sale).toMatchObject({ offline: true, createdAt: madeAt.toISOString() })
        expect((await postSale(body)).status).toBe(200)
        expect(await stockOf(product.id)).toBe(9)
    })

    it("a tentativa online que ficou sem resposta e o reenvio offline são a mesma venda", async () => {
        const product = await createProduct(companyId, 10)
        const body = { items: [{ productId: product.id, quantity: 1 }], idempotencyKey: randomUUID() }
        expect((await postSale(body)).status).toBe(201)
        expect((await postSale({ ...body, items: [{ ...body.items[0], unitPrice: 10 }], offline: offline() })).status).toBe(200)
        expect(await getDb().sale.count()).toBe(1)
    })

    it("mantém o preço cobrado se ele mudou depois, com registro na auditoria", async () => {
        const product = await createProduct(companyId, 10, 12)
        const res = await postSale({ items: [{ productId: product.id, quantity: 1, unitPrice: 10 }], idempotencyKey: randomUUID(), offline: offline() })
        expect((await res.json()).total).toBe(10)
        expect(await getDb().auditLog.count({ where: { action: "OFFLINE_SALE_PRICE_CHANGED" } })).toBe(1)
    })

    it("o preço enviado não serve para furar o limite de desconto, nem vale em venda online", async () => {
        const product = await createProduct(companyId, 10, 100)
        const items = [{ productId: product.id, quantity: 1, unitPrice: 1 }]
        expect((await postSale({ items, idempotencyKey: randomUUID(), offline: offline() })).status).toBe(409)
        expect((await (await postSale({ items })).json()).total).toBe(100)
    })

    it("recusa outra empresa, data fora do intervalo e falta de chave", async () => {
        const product = await createProduct(companyId, 10)
        const items = [{ productId: product.id, quantity: 1 }]
        const send = (data: object) => postSale({ items, idempotencyKey: randomUUID(), ...data })
        expect((await send({ offline: offline(new Date(), "outra") })).status).toBe(409)
        expect((await send({ offline: offline(new Date(Date.now() + 60 * 60 * 1000)) })).status).toBe(400)
        expect((await send({ offline: offline(new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)) })).status).toBe(400)
        expect((await send({ offline: offline(), idempotencyKey: undefined })).status).toBe(400)
        expect(await getDb().sale.count()).toBe(0)
    })
})
