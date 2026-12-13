import { describe, expect, it } from "vitest"
import { formatCurrency, paymentMethodLabel } from "./format"

describe("format desktop", () => {
    it("formata valores em reais", () => {
        expect(formatCurrency(12.5)).toContain("12,50")
    })

    it("traduz formas de pagamento", () => {
        expect(paymentMethodLabel("MONEY")).toBe("Dinheiro")
        expect(paymentMethodLabel("PIX")).toBe("PIX")
    })
})
