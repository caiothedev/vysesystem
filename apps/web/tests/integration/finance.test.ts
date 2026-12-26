import { beforeEach, describe, expect, it } from "vitest"
import { getDb } from "@/_lib/db"
import { POST as openRegister } from "@/app/api/cash-registers/route"
import { POST as closeRegister } from "@/app/api/cash-registers/[id]/close/route"
import { GET as getCurrentRegister } from "@/app/api/cash-registers/current/route"
import { GET as getCredit } from "@/app/api/clients/[id]/credit/route"
import { DELETE as deleteClient, PATCH as updateClient } from "@/app/api/clients/[id]/route"
import { POST as postClient } from "@/app/api/clients/route"
import { DELETE as reversePayment } from "@/app/api/finance/entries/[id]/payments/[paymentId]/route"
import { POST as payEntry } from "@/app/api/finance/entries/[id]/payments/route"
import { PATCH as updateEntry } from "@/app/api/finance/entries/[id]/route"
import { GET as listEntries, POST as createEntry } from "@/app/api/finance/entries/route"
import { GET as getProfit } from "@/app/api/finance/profit/route"
import { GET as getSummary } from "@/app/api/finance/summary/route"
import { PATCH as updatePurchase } from "@/app/api/purchases/[id]/route"
import { POST as createPurchase } from "@/app/api/purchases/route"
import { POST as returnSale } from "@/app/api/sales/[id]/returns/route"
import { PATCH as updateSale } from "@/app/api/sales/[id]/route"
import { POST as createSale } from "@/app/api/sales/route"
import { addMember, createProduct, createUser, emptyRequest, getRequest, jsonRequest, routeParams, signIn, stockOf } from "./helpers"

let companyId: string

const postSale = (body: object) => createSale(jsonRequest("/api/sales", body))
const patchSale = (id: string, status: string) => updateSale(jsonRequest(`/api/sales/${id}`, { status }, "PATCH"), routeParams(id))
const pay = (id: string, body: object) => payEntry(jsonRequest(`/api/finance/entries/${id}/payments`, { method: "PIX", ...body }), routeParams(id))
const post = (body: object) => createEntry(jsonRequest("/api/finance/entries", { type: "PAYABLE", description: "Aluguel", amount: 100, dueDate: "2026-12-10", ...body }))
const list = async (query = "") => (await listEntries(getRequest(`/api/finance/entries?${query}`))).json()
const createClient = (creditLimit?: number) => getDb().client.create({ data: { companyId, name: "Maria", email: "maria@exemplo.com", creditLimit } })
const refund = (sale: { id: string, items: { id: string }[] }, quantity: number, refundMethod: string) =>
    returnSale(jsonRequest(`/api/sales/${sale.id}/returns`, { items: [{ saleItemId: sale.items[0].id, quantity }], refundMethod, reason: "Defeito" }), routeParams(sale.id))

async function creditSale(customerId: string, quantity = 1, extra: object = {}) {
    const product = await createProduct(companyId, 100, 10, 4)
    return postSale({ items: [{ productId: product.id, quantity }], paymentMethod: "STORE_CREDIT", customerId, ...extra })
}

beforeEach(async () => {
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("fiado", () => {
    it("vira conta a receber do cliente, com o vencimento combinado", async () => {
        const client = await createClient()
        const sale = await (await creditSale(client.id, 3, { creditDueDate: "2027-01-15" })).json()
        expect(sale.creditDueDate).toBe("2027-01-15")

        const { items: [entry] } = await list("type=RECEIVABLE")
        expect(entry).toMatchObject({ saleId: sale.id, clientId: client.id, amount: 30, remaining: 30, dueDate: "2027-01-15", status: "OPEN" })
    })

    it("só a parte fiada de um pagamento dividido vira dívida", async () => {
        const client = await createClient()
        await creditSale(client.id, 3, { paymentMethod: undefined, payments: [{ method: "PIX", amount: 12 }, { method: "STORE_CREDIT", amount: 18 }] })
        expect((await list("type=RECEIVABLE")).items[0].amount).toBe(18)
    })

    it("exige cliente e respeita o limite, contando as dívidas em aberto", async () => {
        const product = await createProduct(companyId, 10)
        expect((await postSale({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: "STORE_CREDIT" })).status).toBe(400)

        const client = await createClient(50)
        expect((await creditSale(client.id, 4)).status).toBe(201)
        const refused = await creditSale(client.id, 2)
        expect(refused.status).toBe(409)
        expect(await getDb().sale.count()).toBe(1)
        expect((await creditSale(client.id, 1)).status).toBe(201)

        const credit = await (await getCredit(getRequest(`/api/clients/${client.id}/credit?today=2026-12-25`), routeParams(client.id))).json()
        expect(credit).toMatchObject({ openAmount: 50, limit: 50, available: 0, overdueAmount: 0 })
    })

    it("duas vendas simultâneas não passam do limite juntas", async () => {
        const client = await createClient(50)
        const product = await createProduct(companyId, 100)
        const sell = () => postSale({ items: [{ productId: product.id, quantity: 3 }], paymentMethod: "STORE_CREDIT", customerId: client.id })
        const statuses = (await Promise.all([sell(), sell()])).map(res => res.status)
        expect(statuses.sort()).toEqual([201, 409])
    })

    it("pendente só gera a dívida ao ser concluída, e cancelar a apaga", async () => {
        const client = await createClient()
        const sale = await (await creditSale(client.id, 1, { status: "PENDING" })).json()
        expect((await list()).total).toBe(0)
        expect((await patchSale(sale.id, "COMPLETED")).status).toBe(200)
        expect((await list("status=OPEN")).total).toBe(1)
        expect((await patchSale(sale.id, "CANCELLED")).status).toBe(200)
        expect((await list("status=OPEN")).total).toBe(0)
    })

    it("com parte recebida, a venda não pode ser cancelada", async () => {
        const client = await createClient()
        const sale = await (await creditSale(client.id, 2)).json()
        const { items: [entry] } = await list()
        await pay(entry.id, { amount: 5 })
        expect((await patchSale(sale.id, "CANCELLED")).status).toBe(409)
    })

    it("devolução abate a dívida e não devolve dinheiro que não entrou", async () => {
        const client = await createClient()
        const sale = await (await creditSale(client.id, 3)).json()
        expect((await refund(sale, 1, "MONEY")).status).toBe(409)
        expect((await refund(sale, 1, "STORE_CREDIT")).status).toBe(201)
        const { items: [entry] } = await list()
        expect(entry).toMatchObject({ amount: 20, remaining: 20 })

        // Pagou 15: dos 20 restantes, só 5 podem ser abatidos, e 10 (1 item) podem voltar em dinheiro
        await pay(entry.id, { amount: 15 })
        expect((await refund(sale, 1, "STORE_CREDIT")).status).toBe(409)
        expect((await refund(sale, 1, "MONEY")).status).toBe(201)
    })

    it("devolver tudo quita a conta", async () => {
        const client = await createClient()
        const sale = await (await creditSale(client.id, 2)).json()
        await refund(sale, 2, "STORE_CREDIT")
        expect((await list()).items[0]).toMatchObject({ status: "CANCELLED", remaining: 0 })
        // Sem dívida em aberto, o cliente pode ser excluído
        expect((await deleteClient(emptyRequest(`/api/clients/${client.id}`, "DELETE"), routeParams(client.id))).status).toBe(204)
    })

    it("cliente com dívida não pode ser excluído", async () => {
        const client = await createClient()
        await creditSale(client.id)
        expect((await deleteClient(emptyRequest(`/api/clients/${client.id}`, "DELETE"), routeParams(client.id))).status).toBe(409)
    })
})

describe("contas a pagar e a receber", () => {
    it("divide em parcelas mensais sem perder centavos", async () => {
        const entries = await (await post({ amount: 100, installments: 3, dueDate: "2027-01-31" })).json()
        expect(entries.map((entry: { amount: number, dueDate: string }) => [entry.amount, entry.dueDate])).toEqual([
            [33.34, "2027-01-31"], [33.33, "2027-02-28"], [33.33, "2027-03-31"],
        ])
    })

    it("recebe em partes e recusa valor acima do restante", async () => {
        const [entry] = await (await post({})).json()
        expect(await (await pay(entry.id, { amount: 40 })).json()).toMatchObject({ status: "OPEN", remaining: 60 })
        expect((await pay(entry.id, { amount: 60.01 })).status).toBe(400)
        expect(await (await pay(entry.id, { amount: 60 })).json()).toMatchObject({ status: "PAID", remaining: 0 })
        expect((await pay(entry.id, { amount: 1 })).status).toBe(409)
        expect((await pay(entry.id, { amount: 1, method: "STORE_CREDIT" })).status).toBe(400)
    })

    it("dois pagamentos simultâneos não pagam a conta duas vezes", async () => {
        const [entry] = await (await post({})).json()
        const statuses = (await Promise.all([pay(entry.id, { amount: 100 }), pay(entry.id, { amount: 100 })])).map(res => res.status)
        expect(statuses.sort()).toEqual([201, 409])
        expect(await getDb().financialPayment.count()).toBe(1)
    })

    it("em dinheiro passa pelo caixa aberto, e o estorno desfaz", async () => {
        const register = await (await openRegister(jsonRequest("/api/cash-registers", { openingAmount: 50 }))).json()
        const expected = async () => (await (await getCurrentRegister()).json()).summary.expectedCash
        const [bill] = await (await post({})).json()
        const [income] = await (await post({ type: "RECEIVABLE", description: "Serviço", amount: 80 })).json()

        expect((await pay(bill.id, { amount: 60, method: "MONEY" })).status).toBe(409)
        await pay(income.id, { amount: 80, method: "MONEY" })
        expect(await expected()).toBe(130)
        const paid = await (await pay(bill.id, { amount: 100, method: "MONEY" })).json()
        expect(await expected()).toBe(30)

        const reverse = (id: string, paymentId: string) => reversePayment(emptyRequest("/", "DELETE"), { params: Promise.resolve({ id, paymentId }) })
        expect(await (await reverse(bill.id, paid.payments[0].id)).json()).toMatchObject({ status: "OPEN", remaining: 100, payments: [] })
        expect(await expected()).toBe(130)

        // Depois do fechamento, o caixa não muda mais
        const again = await (await pay(bill.id, { amount: 100, method: "MONEY" })).json()
        expect((await closeRegister(jsonRequest(`/api/cash-registers/${register.id}/close`, { closingAmount: 30 }), routeParams(register.id))).status).toBe(200)
        expect((await reverse(bill.id, again.payments[0].id)).status).toBe(409)
    })

    it("filtra vencidas e resume os totais pela data de quem consulta", async () => {
        await post({ dueDate: "2026-12-24", amount: 10 })
        await post({ dueDate: "2026-12-25", amount: 20 })
        await post({ dueDate: "2027-02-01", amount: 30 })
        expect((await list("type=PAYABLE&status=OVERDUE&today=2026-12-25")).items.map((entry: { amount: number }) => entry.amount)).toEqual([10])

        const summary = await (await getSummary(getRequest("/api/finance/summary?today=2026-12-25"))).json()
        expect(summary.payable).toEqual({ open: { amount: 60, count: 3 }, overdue: { amount: 10, count: 1 }, dueSoon: { amount: 20, count: 1 } })
    })

    it("só cancela conta avulsa e sem pagamentos", async () => {
        const cancel = (id: string) => updateEntry(jsonRequest(`/api/finance/entries/${id}`, { status: "CANCELLED" }, "PATCH"), routeParams(id))
        const [entry] = await (await post({})).json()
        await pay(entry.id, { amount: 1 })
        expect((await cancel(entry.id)).status).toBe(409)

        const [other] = await (await post({})).json()
        expect((await cancel(other.id)).status).toBe(200)

        await creditSale((await createClient()).id)
        expect((await cancel((await list("type=RECEIVABLE")).items[0].id)).status).toBe(409)
    })

    it("o operador cadastra e edita clientes, mas não mexe no limite de fiado", async () => {
        const client = await createClient(50)
        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        const patch = (body: object) => updateClient(jsonRequest(`/api/clients/${client.id}`, body, "PATCH"), routeParams(client.id))

        expect((await postClient(jsonRequest("/api/clients", { name: "Novo", email: "novo@exemplo.com", creditLimit: 9999 }))).status).toBe(403)
        expect((await postClient(jsonRequest("/api/clients", { name: "Novo", email: "novo@exemplo.com" }))).status).toBe(201)
        expect((await patch({ creditLimit: 9999 })).status).toBe(403)
        expect((await patch({ creditLimit: null })).status).toBe(403)
        expect((await patch({ phone: "71999990000" })).status).toBe(200)
        expect((await getDb().client.findUniqueOrThrow({ where: { id: client.id } })).creditLimit?.toString()).toBe("50")
    })

    it("o operador só vê e recebe o fiado; outra empresa não vê nada", async () => {
        const [bill] = await (await post({})).json()
        await creditSale((await createClient()).id)

        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        const visible = await list()
        expect(visible.items.map((entry: { type: string }) => entry.type)).toEqual(["RECEIVABLE"])
        expect((await list("type=PAYABLE")).total).toBe(0)
        expect((await pay(bill.id, { amount: 1 })).status).toBe(404)
        expect((await pay(visible.items[0].id, { amount: 1 })).status).toBe(201)
        expect((await post({})).status).toBe(403)
        expect((await getProfit(getRequest("/api/finance/profit?month=2026-12&timeZone=UTC"))).status).toBe(403)

        const other = await createUser({ username: "outro", email: "outro@exemplo.com" })
        await signIn(other.user.id)
        expect((await list()).total).toBe(0)
        expect((await pay(bill.id, { amount: 1 })).status).toBe(404)
    })
})

describe("compra a prazo", () => {
    it("gera as parcelas e cancelar a entrada as cancela", async () => {
        const supplier = await getDb().supplier.create({ data: { companyId, name: "Distribuidora" } })
        const product = await createProduct(companyId, 0)
        const purchase = await (await createPurchase(jsonRequest("/api/purchases", {
            supplierId: supplier.id, items: [{ productId: product.id, quantity: 10, unitCost: 5 }], payable: { dueDate: "2027-01-10", installments: 2 },
        }))).json()
        expect((await list("type=PAYABLE")).items.map((entry: { amount: number }) => entry.amount)).toEqual([25, 25])

        const cancel = () => updatePurchase(jsonRequest(`/api/purchases/${purchase.id}`, { status: "CANCELLED" }, "PATCH"), routeParams(purchase.id))
        expect((await cancel()).status).toBe(200)
        expect((await list("status=OPEN")).total).toBe(0)
        expect(await stockOf(product.id)).toBe(0)
    })
})

describe("relatório de lucro", () => {
    it("desconta custo, devoluções e despesas, sem contar a compra de mercadoria", async () => {
        const month = new Date().toISOString().slice(0, 7)
        const product = await createProduct(companyId, 100, 10, 4)
        const sale = await (await postSale({ items: [{ productId: product.id, quantity: 5 }], discount: 5, paymentMethod: "PIX" })).json()
        // Mudar o custo depois não altera o lucro de uma venda já feita
        await getDb().product.update({ where: { id: product.id }, data: { unitCost: 9 } })
        await refund(sale, 1, "PIX")
        await post({ dueDate: `${month}-10`, amount: 7, category: "Aluguel" })
        await post({ type: "RECEIVABLE", description: "Serviço", dueDate: `${month}-10`, amount: 3 })
        const supplier = await getDb().supplier.create({ data: { companyId, name: "Distribuidora" } })
        await createPurchase(jsonRequest("/api/purchases", {
            supplierId: supplier.id, items: [{ productId: product.id, quantity: 1, unitCost: 500 }], payable: { dueDate: `${month}-20` },
        }))

        const report = await (await getProfit(getRequest(`/api/finance/profit?month=${month}&timeZone=UTC`))).json()
        expect(report.current).toMatchObject({ netRevenue: 36, costOfGoods: 16, grossProfit: 20, otherIncome: 3, expenses: 7, netProfit: 16, itemsWithoutCost: 0 })
        expect(report.topProducts).toEqual([expect.objectContaining({ id: product.id, quantity: 4, revenue: 36, cost: 16, profit: 20 })])
        expect(report.expensesByCategory).toEqual([{ category: "Aluguel", amount: 7 }])
        expect(report.months).toHaveLength(12)
    })
})
