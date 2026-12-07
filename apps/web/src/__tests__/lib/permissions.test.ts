import { describe, expect, it } from "vitest"
import { can } from "@/_lib/permissions"

describe("can", () => {
    it("CASHIER opera o caixa, mas não cancela, não ajusta estoque e não vê salários", () => {
        expect(can("CASHIER", "sales.create")).toBe(true)
        expect(can("CASHIER", "sales.complete")).toBe(true)
        expect(can("CASHIER", "cash.operate")).toBe(true)
        expect(can("CASHIER", "clients.write")).toBe(true)

        expect(can("CASHIER", "sales.cancel")).toBe(false)
        expect(can("CASHIER", "stock.adjust")).toBe(false)
        expect(can("CASHIER", "employees.salary")).toBe(false)
        expect(can("CASHIER", "cash.manage")).toBe(false)
        expect(can("CASHIER", "audit.read")).toBe(false)
    })

    it("MANAGER administra a loja, mas não a empresa", () => {
        expect(can("MANAGER", "sales.cancel")).toBe(true)
        expect(can("MANAGER", "purchases.write")).toBe(true)
        expect(can("MANAGER", "audit.read")).toBe(true)
        expect(can("MANAGER", "company.manage")).toBe(false)
    })

    it("OWNER pode tudo; sem papel, nada", () => {
        expect(can("OWNER", "company.manage")).toBe(true)
        expect(can("OWNER", "sales.create")).toBe(true)
        expect(can(null, "sales.read")).toBe(false)
        expect(can(undefined, "sales.read")).toBe(false)
    })
})