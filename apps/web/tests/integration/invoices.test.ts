import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { isValidAccessKey } from "@/_lib/invoices/rules"
import { POST as cancelInvoice } from "@/app/api/sales/[id]/invoice/cancel/route"
import { GET as getInvoice, POST as emitInvoice } from "@/app/api/sales/[id]/invoice/route"
import { GET as getSale, PATCH as updateSale } from "@/app/api/sales/[id]/route"
import { POST as createSale } from "@/app/api/sales/route"
import { addMember, createProduct, createUser, emptyRequest, getRequest, jsonRequest, routeParams, signIn } from "./helpers"

// Sem FISCAL_PROVIDER, fora de produção, a emissão usa o provedor simulado

let companyId: string
let ownerId: string

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    ownerId = user.id
    await getDb().company.update({
        where: { id: companyId },
        data: { cnpj: "59949612000178", uf: "BA", stateRegistration: "123456789", taxRegime: "SIMPLES_NACIONAL" },
    })
    await signIn(user.id)
})

async function fiscalProduct(overrides: { ncm?: string } = {}) {
    const product = await createProduct(companyId, 20, 10)
    return getDb().product.update({ where: { id: product.id }, data: { ncm: overrides.ncm ?? "18063210" } })
}

async function sell(productId: string, body: object = {}) {
    const res = await createSale(jsonRequest("/api/sales", { items: [{ productId, quantity: 2 }], paymentMethod: "MONEY", ...body }))
    return (await res.json()).id as string
}

const emit = (saleId: string) => emitInvoice(emptyRequest(`/api/sales/${saleId}/invoice`, "POST"), routeParams(saleId))
const cancel = (saleId: string, justification: string) =>
    cancelInvoice(jsonRequest(`/api/sales/${saleId}/invoice/cancel`, { justification }), routeParams(saleId))
const JUSTIFICATION = "Cliente desistiu da compra no caixa"

describe("emissão da NFC-e", () => {
    it("autoriza a venda concluída, numera em sequência e aparece na venda", async () => {
        const product = await fiscalProduct()
        const first = await sell(product.id)
        const second = await sell(product.id)

        const res = await emit(first)
        expect(res.status).toBe(201)
        const invoice = await res.json()
        expect(invoice).toMatchObject({ status: "AUTHORIZED", number: 1, series: 1, environment: "HOMOLOGATION", provider: "simulado" })
        expect(isValidAccessKey(invoice.accessKey)).toBe(true)
        expect(invoice.cancellableUntil).toBeDefined()

        expect((await (await emit(second)).json()).number).toBe(2)

        const sale = await (await getSale(getRequest(`/api/sales/${first}`), routeParams(first))).json()
        expect(sale.invoice.accessKey).toBe(invoice.accessKey)
        expect((await (await getInvoice(getRequest(`/api/sales/${first}/invoice`), routeParams(first))).json()).id).toBe(invoice.id)
        expect(await getDb().auditLog.count({ where: { action: "INVOICE_AUTHORIZED" } })).toBe(2)
    })

    it("não emite duas vezes para a mesma venda", async () => {
        const saleId = await sell((await fiscalProduct()).id)
        const [a, b] = await Promise.all([emit(saleId), emit(saleId)])
        expect([a.status, b.status].sort()).toEqual([201, 409])
        expect(await getDb().invoice.count()).toBe(1)
    })

    it("lista o que falta no cadastro sem criar a nota", async () => {
        const saleId = await sell((await fiscalProduct({ ncm: "" })).id)
        const res = await emit(saleId)
        expect(res.status).toBe(422)
        expect((await res.json()).message).toContain("Informe o NCM")
        expect(await getDb().invoice.count()).toBe(0)
    })

    it("recusa venda pendente", async () => {
        const saleId = await sell((await fiscalProduct()).id, { status: "PENDING" })
        expect((await emit(saleId)).status).toBe(409)
    })

    it("venda de outra empresa não é encontrada", async () => {
        const saleId = await sell((await fiscalProduct()).id)
        const { user } = await createUser({ username: "outra", email: "outra@exemplo.com" })
        await signIn(user.id)
        expect((await emit(saleId)).status).toBe(404)
    })
})

describe("cancelamento da NFC-e", () => {
    it("CASHIER emite mas não cancela; MANAGER cancela com justificativa", async () => {
        const saleId = await sell((await fiscalProduct()).id)
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        expect((await emit(saleId)).status).toBe(201)
        expect((await cancel(saleId, JUSTIFICATION)).status).toBe(403)

        const manager = await addMember(companyId, "MANAGER")
        await signIn(manager.id)
        expect((await cancel(saleId, "curta")).status).toBe(400)

        const res = await cancel(saleId, JUSTIFICATION)
        expect(res.status).toBe(200)
        expect(await res.json()).toMatchObject({ status: "CANCELLED", cancelReason: JUSTIFICATION })
        expect(await getDb().auditLog.count({ where: { action: "INVOICE_CANCELLED" } })).toBe(1)

        // Nota cancelada não é reemitida
        expect((await emit(saleId)).status).toBe(409)
    })

    it("a venda com NFC-e autorizada só é cancelada depois da nota", async () => {
        const product = await fiscalProduct()
        const saleId = await sell(product.id)
        await emit(saleId)

        const cancelSale = () => updateSale(jsonRequest(`/api/sales/${saleId}`, { status: "CANCELLED" }, "PATCH"), routeParams(saleId))
        expect((await cancelSale()).status).toBe(409)

        await signIn(ownerId)
        await cancel(saleId, JUSTIFICATION)
        expect((await cancelSale()).status).toBe(200)
    })

    it("depois de 30 minutos não cancela mais", async () => {
        const saleId = await sell((await fiscalProduct()).id)
        await emit(saleId)
        await getDb().invoice.updateMany({ data: { authorizedAt: new Date(Date.now() - 31 * 60_000) } })

        const res = await cancel(saleId, JUSTIFICATION)
        expect(res.status).toBe(409)
        expect((await res.json()).message).toContain("prazo")
    })
})