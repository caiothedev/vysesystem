import { describe, expect, it } from "vitest"
import { canEmitInvoice, canSeeReports } from "./permissions"

describe("permissions mobile", () => {
    it("mostra relatórios apenas para OWNER e MANAGER", () => {
        expect(canSeeReports("OWNER")).toBe(true)
        expect(canSeeReports("MANAGER")).toBe(true)
        expect(canSeeReports("CASHIER")).toBe(false)
        expect(canSeeReports(null)).toBe(false)
    })

    it("permite emissão de NFC-e para usuários associados a uma empresa", () => {
        expect(canEmitInvoice("CASHIER")).toBe(true)
        expect(canEmitInvoice(null)).toBe(false)
    })
})
