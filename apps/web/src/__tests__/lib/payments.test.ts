import { describe, expect, it } from "vitest"
import { planRefund, resolvePayments } from "@vysesystem/schemas"

describe("resolvePayments", () => {
    it("pagamento único no valor exato", () => {
        const result = resolvePayments(50, [{ method: "PIX", amount: 50 }])
        expect(result).toMatchObject({ ok: true, change: 0, primaryMethod: "PIX", payments: [{ method: "PIX", amount: 50 }] })
    })

    it("dinheiro acima do total vira troco e o valor aplicado sai sem ele", () => {
        const result = resolvePayments(37.5, [{ method: "MONEY", amount: 50 }])
        expect(result).toMatchObject({ ok: true, change: 12.5, tendered: 50, payments: [{ method: "MONEY", amount: 37.5 }] })
    })

    it("divide entre formas e calcula o troco só sobre o dinheiro", () => {
        const result = resolvePayments(100, [{ method: "CREDIT_CARD", amount: 70 }, { method: "MONEY", amount: 50 }])
        expect(result).toMatchObject({
            ok: true,
            change: 20,
            primaryMethod: "CREDIT_CARD",
            payments: [{ method: "CREDIT_CARD", amount: 70 }, { method: "MONEY", amount: 30 }],
        })
    })

    it("junta formas repetidas", () => {
        const result = resolvePayments(30, [{ method: "PIX", amount: 10 }, { method: "PIX", amount: 20 }])
        expect(result).toMatchObject({ ok: true, payments: [{ method: "PIX", amount: 30 }] })
    })

    it("recusa valor que não cobre o total e informa quanto falta", () => {
        expect(resolvePayments(100, [{ method: "PIX", amount: 60.1 }])).toEqual({ ok: false, error: expect.any(String), missing: 39.9 })
    })

    it("recusa troco em forma que não é dinheiro", () => {
        expect(resolvePayments(100, [{ method: "CREDIT_CARD", amount: 120 }]).ok).toBe(false)
    })

    it("descarta o dinheiro que virou só troco", () => {
        const result = resolvePayments(10, [{ method: "PIX", amount: 10 }, { method: "MONEY", amount: 5 }])
        expect(result).toMatchObject({ ok: true, change: 5, payments: [{ method: "PIX", amount: 10 }] })
    })
})

describe("planRefund", () => {
    const items = [
        { id: "a", quantity: 3, returnedQuantity: 0, unitPrice: 10 },
        { id: "b", quantity: 1, returnedQuantity: 0, unitPrice: 20 },
    ]

    it("rateia o desconto da venda", () => {
        // subtotal 50, total 40: cada real de item devolve 0,80
        const plan = planRefund({ subtotal: 50, total: 40, refundedTotal: 0 }, items, [{ saleItemId: "a", quantity: 1 }])
        expect(plan).toEqual({ ok: true, amount: 8, items: [{ saleItemId: "a", quantity: 1, total: 10 }] })
    })

    it("a última devolução reembolsa exatamente o que falta", () => {
        const plan = planRefund(
            { subtotal: 30, total: 29.99, refundedTotal: 9.99 },
            [{ id: "a", quantity: 3, returnedQuantity: 1, unitPrice: 10 }],
            [{ saleItemId: "a", quantity: 2 }],
        )
        expect(plan).toMatchObject({ ok: true, amount: 20 })
    })

    it("recusa devolver mais que o disponível", () => {
        const plan = planRefund({ subtotal: 50, total: 50, refundedTotal: 0 }, items, [{ saleItemId: "a", quantity: 2 }, { saleItemId: "a", quantity: 2 }])
        expect(plan.ok).toBe(false)
    })

    it("recusa item de outra venda", () => {
        expect(planRefund({ subtotal: 50, total: 50, refundedTotal: 0 }, items, [{ saleItemId: "x", quantity: 1 }]).ok).toBe(false)
    })
})