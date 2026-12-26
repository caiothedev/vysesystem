import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { POST as importRoute } from "@/app/api/products/import/route"
import { PATCH as updatePurchase } from "@/app/api/purchases/[id]/route"
import { nfeXml } from "../fixtures/nfe"
import { addMember, createProduct, createUser, jsonRequest, routeParams, signIn, stockOf } from "./helpers"

let companyId: string

async function importFile(body: object) {
    const res = await importRoute(jsonRequest("/api/products/import", body))
    return { status: res.status, body: await res.json() }
}

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("CSV", () => {
    const content = [
        "Código;Nome;Código de barras;Unidade;Preço de venda;Custo;Estoque;Estoque mínimo",
        "10;Café 500g;7891000100103;UN;18,90;12,00;30;5",
        ";Queijo minas;;KG;39,90;25,00;2,350;1",
        ";Sem preço;;UN;;1;1;",
    ].join("\n")

    it("confere sem gravar e depois grava as linhas válidas", async () => {
        const preview = await importFile({ format: "csv", content })
        expect(preview.status).toBe(200)
        expect(preview.body).toMatchObject({ committed: false, created: 2, updated: 0, errors: 1 })
        expect(await getDb().product.count()).toBe(0)

        const done = await importFile({ format: "csv", content, commit: true })
        expect(done.status).toBe(201)
        const products = await getDb().product.findMany({ orderBy: { code: "asc" } })
        expect(products.map(product => [product.code, product.name, Number(product.quantityInStock), Number(product.minStock)])).toEqual([
            [1, "Queijo minas", 2.35, 1], [10, "Café 500g", 30, 5],
        ])
        expect(await getDb().stockMovement.count()).toBe(2)
    })

    it("importar de novo atualiza preços sem duplicar nem somar estoque", async () => {
        await importFile({ format: "csv", content, commit: true })
        const again = await importFile({ format: "csv", content: content.replace("18,90", "19,90"), commit: true })
        expect(again.body).toMatchObject({ created: 0, updated: 2 })
        const coffee = await getDb().product.findFirstOrThrow({ where: { code: 10 } })
        expect([Number(coffee.finalPrice), Number(coffee.quantityInStock)]).toEqual([19.9, 30])
    })

    it("aponta código de barras de outro produto e linhas repetidas", async () => {
        const product = await createProduct(companyId, 1)
        await getDb().product.update({ where: { id: product.id }, data: { barcode: "7891000100103" } })
        const { body } = await importFile({ format: "csv", content: "Nome;Preço;EAN;Código\nA;1;7891000100103;55\nB;1;;60\nC;1;;60" })
        expect(body.rows.map((row: { action: string }) => row.action)).toEqual(["error", "create", "error"])
    })

    it("arquivo inválido responde 400 e o operador não importa", async () => {
        expect((await importFile({ format: "csv", content: "coluna\n1" })).status).toBe(400)
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        expect((await importFile({ format: "csv", content })).status).toBe(403)
    })
})

describe("NF-e", () => {
    it("cria produtos, fornecedor, entrada no estoque e contas a pagar", async () => {
        const { status, body } = await importFile({ format: "nfe", content: nfeXml(), commit: true, markupPercent: 100 })
        expect(status).toBe(201)
        expect(body).toMatchObject({ created: 2, errors: 0, purchaseNumber: 1, invoice: { number: "123", payables: 2 } })

        const [rice, cheese] = await getDb().product.findMany({ orderBy: { code: "asc" } })
        expect(rice).toMatchObject({ barcode: "7891000100103", ncm: "10063021", icmsOrigin: 2 })
        expect([Number(rice.unitCost), Number(rice.finalPrice), Number(rice.quantityInStock)]).toEqual([20, 40, 10])
        expect([cheese.name, cheese.unit, Number(cheese.unitCost), Number(cheese.quantityInStock)]).toEqual(["QUEIJO & CIA", "KG", 9.5, 10.5])

        const purchase = await getDb().purchase.findFirstOrThrow({ include: { financialEntries: true, supplier: true } })
        expect(Number(purchase.total)).toBe(299.75)
        expect(purchase.supplier?.cnpj).toBe("11222333000181")
        expect(purchase.financialEntries.reduce((sum, entry) => sum + Number(entry.amount), 0)).toBeCloseTo(299.75)
    })

    it("a mesma nota não entra duas vezes, a não ser que a entrada seja cancelada", async () => {
        const send = () => importFile({ format: "nfe", content: nfeXml(), commit: true })
        await send()
        expect((await send()).status).toBe(409)
        expect((await importFile({ format: "nfe", content: nfeXml() })).body.invoice.alreadyImported).toBe(true)

        const purchase = await getDb().purchase.findFirstOrThrow()
        await updatePurchase(jsonRequest(`/api/purchases/${purchase.id}`, { status: "CANCELLED" }, "PATCH"), routeParams(purchase.id))
        expect((await send()).status).toBe(201)
        expect(await getDb().product.count()).toBe(2)
    })

    it("reconhece o produto pelo código de barras e mantém nome e preço", async () => {
        const product = await createProduct(companyId, 3, 33)
        await getDb().product.update({ where: { id: product.id }, data: { barcode: "7891000100103" } })
        const { body } = await importFile({ format: "nfe", content: nfeXml(), commit: true })
        expect(body).toMatchObject({ created: 1, updated: 1 })
        expect(await stockOf(product.id)).toBe(13)
        const updated = await getDb().product.findUniqueOrThrow({ where: { id: product.id } })
        expect([updated.name, Number(updated.finalPrice), Number(updated.unitCost)]).toEqual([product.name, 33, 20])
    })

    it("recusa a nota da própria empresa e XML que não é NF-e", async () => {
        await getDb().company.update({ where: { id: companyId }, data: { cnpj: "11222333000181" } })
        expect((await importFile({ format: "nfe", content: nfeXml() })).status).toBe(400)
        expect((await importFile({ format: "nfe", content: "<a></a>" })).status).toBe(400)
    })
})
