import { beforeEach, describe, expect, it } from "vitest"
import type { FiscalReport } from "@vysesystem/types"
import { getDb } from "@/_lib/db"
import { GET as fiscalReport } from "@/app/api/fiscal/route"
import { GET as fiscalExport } from "@/app/api/fiscal/export/route"
import { addMember, createUser, getRequest, signIn } from "./helpers"

const TZ = "America/Sao_Paulo"
let companyId: string
let saleNumber = 0

type SaleSeed = {
    at: string
    subtotal: number
    discount?: number
    status?: "COMPLETED" | "CANCELLED" | "PENDING"
    payments?: { method: "MONEY" | "PIX" | "CREDIT_CARD", amount: number }[]
    customerName?: string
}

async function seedSale({ at, subtotal, discount = 0, status = "COMPLETED", payments, customerName }: SaleSeed) {
    const total = subtotal - discount
    const list = payments ?? [{ method: "MONEY" as const, amount: total }]
    return getDb().sale.create({
        data: {
            companyId,
            number: ++saleNumber,
            subtotal,
            discount,
            total,
            paymentMethod: list[0].method,
            status,
            customerName,
            createdAt: new Date(at),
            payments: { create: list },
        },
    })
}

async function report(query: string): Promise<FiscalReport> {
    const res = await fiscalReport(getRequest(`/api/fiscal?${query}`))
    expect(res.status).toBe(200)
    return res.json() as Promise<FiscalReport>
}

beforeEach(async () => {
    saleNumber = 0
    const { user, company } = await createUser()
    companyId = company.id
    await signIn(user.id)
})

describe("GET /api/fiscal", () => {
    beforeEach(async () => {
        // 30/11 às 23h em São Paulo (já é 01/12 em UTC): conta em novembro
        await seedSale({ at: "2026-12-01T02:00:00Z", subtotal: 40 })
        await seedSale({ at: "2026-12-05T15:00:00Z", subtotal: 100, discount: 10, payments: [{ method: "PIX", amount: 60 }, { method: "MONEY", amount: 30 }] })
        const returned = await seedSale({ at: "2026-12-10T15:00:00Z", subtotal: 50, payments: [{ method: "CREDIT_CARD", amount: 50 }] })
        await seedSale({ at: "2026-12-11T15:00:00Z", subtotal: 999, status: "CANCELLED" })
        await seedSale({ at: "2026-12-12T15:00:00Z", subtotal: 777, status: "PENDING" })
        // Venda de março: aparece no histórico, fora do mês
        await seedSale({ at: "2026-03-15T15:00:00Z", subtotal: 200 })

        const db = getDb()
        // Devolução em janeiro de uma venda de dezembro: reduz janeiro, não dezembro
        await db.saleReturn.create({ data: { companyId, saleId: returned.id, amount: 20, refundMethod: "CREDIT_CARD", reason: "Defeito", userName: "Caio", createdAt: new Date("2027-01-03T15:00:00Z") } })
        await db.saleReturn.create({ data: { companyId, saleId: returned.id, amount: 5, refundMethod: "MONEY", reason: "Troca", userName: "Caio", createdAt: new Date("2026-12-20T15:00:00Z") } })

        await db.purchase.create({ data: { companyId, number: 1, supplierName: "Atacado", total: 300, status: "RECEIVED", createdAt: new Date("2026-12-02T15:00:00Z") } })
        await db.purchase.create({ data: { companyId, number: 2, supplierName: "Atacado", total: 80, status: "CANCELLED", createdAt: new Date("2026-12-03T15:00:00Z") } })

        // Outra empresa nunca entra
        const other = await db.company.create({ data: { name: "Outra" } })
        await db.sale.create({ data: { companyId: other.id, number: 1, subtotal: 5000, discount: 0, total: 5000, paymentMethod: "PIX", status: "COMPLETED", createdAt: new Date("2026-12-05T15:00:00Z") } })
    })

    it("apura o mês no fuso do caixa", async () => {
        const data = await report(`month=2026-12&timeZone=${TZ}`)
        expect(data.current).toEqual({
            month: "2026-12",
            salesCount: 2,
            grossRevenue: 150,
            discounts: 10,
            salesTotal: 140,
            returns: 5,
            returnsCount: 1,
            netRevenue: 135,
            cancelledCount: 1,
            cancelledTotal: 999,
            purchasesTotal: 300,
            purchasesCount: 1,
        })
        expect(data.averageTicket).toBe(70)
        expect(data.payments).toEqual([
            { method: "PIX", amount: 60, count: 1 },
            { method: "CREDIT_CARD", amount: 50, count: 1 },
            { method: "MONEY", amount: 30, count: 1 },
        ])
        expect(data.refunds).toEqual([{ method: "MONEY", amount: 5, count: 1 }])
    })

    it("monta 12 meses, acumulado do ano e devoluções pela data em que aconteceram", async () => {
        const december = await report(`month=2026-12&timeZone=${TZ}`)
        expect(december.months.map(m => m.month)).toEqual([
            "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
            "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
        ])
        expect(december.months.find(m => m.month === "2026-11")?.netRevenue).toBe(40)
        expect(december.yearToDate).toBe(375)
        expect(december.last12Months).toBe(375)

        const january = await report(`month=2027-01&timeZone=${TZ}`)
        expect(january.current).toMatchObject({ salesCount: 0, returns: 20, netRevenue: -20 })
        expect(january.yearToDate).toBe(-20)
        // Fevereiro de 2026 a janeiro de 2027: sai nada, entra a devolução
        expect(january.last12Months).toBe(355)
    })

    it("em UTC a venda das 23h de 30/11 fica em dezembro", async () => {
        const data = await report("month=2026-12&timeZone=UTC")
        expect(data.current.salesCount).toBe(3)
    })

    it("valida os parâmetros e a permissão", async () => {
        expect((await fiscalReport(getRequest("/api/fiscal?month=2026-13&timeZone=UTC"))).status).toBe(400)
        expect((await fiscalReport(getRequest("/api/fiscal?month=2026-12&timeZone=Lua/Base"))).status).toBe(400)

        const cashier = await addMember(companyId, "CASHIER")
        await signIn(cashier.id)
        expect((await fiscalReport(getRequest(`/api/fiscal?month=2026-12&timeZone=${TZ}`))).status).toBe(403)
    })
})

describe("GET /api/fiscal/export", () => {
    it("gera o CSV das vendas e das devoluções do mês", async () => {
        const sale = await seedSale({ at: "2026-12-05T15:30:00Z", subtotal: 1234.5, discount: 4.5, customerName: "=HYPERLINK(\"x\")", payments: [{ method: "PIX", amount: 1230 }] })
        await seedSale({ at: "2026-12-06T15:00:00Z", subtotal: 10, status: "PENDING" })
        await getDb().saleReturn.create({ data: { companyId, saleId: sale.id, amount: 30, refundMethod: "PIX", reason: "Defeito; troca", userName: "Caio", createdAt: new Date("2026-12-07T13:00:00Z") } })

        const res = await fiscalExport(getRequest(`/api/fiscal/export?month=2026-12&timeZone=${TZ}&kind=sales`))
        expect(res.status).toBe(200)
        expect(res.headers.get("Content-Disposition")).toContain("vendas-2026-12.csv")
        const lines = (await res.text()).replace(/^﻿/, "").trim().split("\r\n")
        expect(lines).toHaveLength(2)
        expect(lines[0]).toBe("Número;Data;Hora;Status;Cliente;Vendedor;Subtotal;Desconto;Total;Devolvido;Pagamentos")
        expect(lines[1]).toBe(`1;05/12/2026;12:30;Concluída;"'=HYPERLINK(""x"")";;1234,50;4,50;1230,00;0,00;PIX 1230,00`)

        const returns = await fiscalExport(getRequest(`/api/fiscal/export?month=2026-12&timeZone=${TZ}&kind=returns`))
        const returnLines = (await returns.text()).replace(/^﻿/, "").trim().split("\r\n")
        expect(returnLines[1]).toBe(`07/12/2026;10:00;1;30,00;PIX;"Defeito; troca";Caio;`)

        expect((await fiscalExport(getRequest(`/api/fiscal/export?month=2026-12&timeZone=${TZ}&kind=tudo`))).status).toBe(400)
    })
})