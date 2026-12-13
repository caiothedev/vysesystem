import { describe, expect, it } from "vitest"
import { currentMonth, formatCurrency, shiftMonth } from "./format"

describe("format mobile", () => {
    it("formata moeda em reais", () => {
        expect(formatCurrency(1250)).toContain("1.250")
    })

    it("calcula mês atual e próximo", () => {
        expect(currentMonth(new Date(2026, 11, 13))).toBe("2026-12")
        expect(shiftMonth("2026-12", 1)).toBe("2027-01")
        expect(shiftMonth("2026-01", -1)).toBe("2025-12")
    })
})
