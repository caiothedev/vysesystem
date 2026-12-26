import { describe, expect, it } from "vitest"
import { addMonths, parseDateOnly, toDateOnly } from "@/_lib/dates"
import { parseCsv, parseDecimal, readCsvProducts } from "@/_lib/imports/csv"
import { parseNfe } from "@/_lib/imports/nfe"
import { barcodeVariants, countUnits, discountProblem, formatQuantity, isValidGtin, isValidQuantity, lineTotal, matchesProductCode, maxDiscount } from "@/_lib/schemas"
import { nfeXml } from "../../../tests/fixtures/nfe"

describe("código de barras", () => {
    it("confere o dígito verificador de EAN-8, UPC-A, EAN-13 e DUN-14", () => {
        for (const code of ["96385074", "036000291452", "7891000100103", "17891000100100"]) expect(isValidGtin(code)).toBe(true)
        for (const code of ["96385075", "7891000100104", "789100010010", "abc", ""]) expect(isValidGtin(code)).toBe(false)
    })

    it("trata UPC-A e EAN-13 com zero à esquerda como o mesmo código", () => {
        expect(barcodeVariants("036000291452")).toContain("0036000291452")
        expect(matchesProductCode({ code: 7, barcode: "036000291452" }, "0036000291452")).toBe(true)
        expect(matchesProductCode({ code: 7 }, "7")).toBe(true)
        expect(matchesProductCode({ code: 7 }, "70")).toBe(false)
    })
})

describe("quantidade", () => {
    it("aceita fração só nas unidades de peso, volume e medida", () => {
        expect(isValidQuantity(0.35, "KG")).toBe(true)
        expect(isValidQuantity(0.35, "UN")).toBe(false)
        expect(isValidQuantity(0.3555, "KG")).toBe(false)
        expect(isValidQuantity(0, "KG")).toBe(false)
    })

    it("arredonda o total da linha em centavos", () => {
        expect(lineTotal(10.5, 0.35)).toBe(3.68)
        expect(lineTotal(19.99, 3)).toBe(59.97)
        expect(lineTotal(1.005, 1)).toBe(1)
    })

    it("formata e conta itens por peso como um", () => {
        expect(formatQuantity(1.5, "KG")).toBe("1,5 kg")
        expect(countUnits([{ quantity: 0.35, unit: "KG" }, { quantity: 3, unit: "UN" }])).toBe(4)
    })
})

describe("desconto", () => {
    it("limita pelo percentual da empresa, com teto de 50%", () => {
        expect(maxDiscount(200, 10)).toBe(20)
        expect(maxDiscount(200, 90)).toBe(100)
        expect(discountProblem(200, 20, 10)).toBeNull()
        expect(discountProblem(200, 20.01, 10)).toContain("10%")
        expect(discountProblem(200, -1, 10)).toBe("Desconto inválido")
        expect(discountProblem(0, 0, 0)).toBeNull()
    })
})

describe("datas", () => {
    it("mantém o dia do vencimento, limitado ao fim do mês", () => {
        const next = (date: string, months: number) => toDateOnly(addMonths(parseDateOnly(date), months))
        expect(next("2027-01-31", 1)).toBe("2027-02-28")
        expect(next("2027-12-15", 1)).toBe("2028-01-15")
        expect(() => parseDateOnly("2027-02-30")).toThrow()
    })
})

describe("CSV", () => {
    it("lê aspas, separadores e quebras de linha", () => {
        expect(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n\r\n"l1\nl2",3')).toEqual([
            { line: 1, cells: ["a", "b"] }, { line: 2, cells: ['x, "y"', "2"] }, { line: 4, cells: ["l1\nl2", "3"] },
        ])
        expect(() => parseCsv('a;b\n"aberto;1')).toThrow("Aspas")
    })

    it("entende números brasileiros e americanos", () => {
        expect(["1.234,56", "1234.56", "R$ 12,50", "1,234.56", "1.234", "0.350", "abc"].map(parseDecimal)).toEqual([1234.56, 1234.56, 12.5, 1234.56, 1234, 0.35, NaN])
    })

    it("explica o erro de cada linha", () => {
        const [ok, scientific, fraction] = readCsvProducts("Produto;Valor;EAN;Qtd\nA;10;;5\nB;10;7,89E+12;1\nC;x;;1,5")
        expect(ok).toMatchObject({ line: 2, name: "A", finalPrice: 10, quantity: 5, error: undefined })
        expect(scientific.error).toContain("notação científica")
        expect(fraction.error).toContain("Preço de venda inválido")
        expect(fraction.error).toContain("inteiro")
    })
})

describe("NF-e", () => {
    it("lê os itens com o custo de aquisição e as duplicatas", () => {
        const nfe = parseNfe(nfeXml())
        expect(nfe).toMatchObject({ number: "123", supplierCnpj: "11222333000181", total: 299.75 })
        expect(nfe.items[1]).toMatchObject({ name: "QUEIJO & CIA", unit: "KG", quantity: 10.5, total: 99.75, unitCost: 9.5, icmsOrigin: 2 })
        expect(nfe.duplicates).toHaveLength(2)
    })

    it("recusa chave inválida, DOCTYPE e outros modelos", () => {
        expect(() => parseNfe(nfeXml().replace(/Id="NFe\d/, 'Id="NFe9'))).toThrow("chave")
        expect(() => parseNfe("<!DOCTYPE x>" + nfeXml())).toThrow("DOCTYPE")
        expect(() => parseNfe(nfeXml().replace("<mod>55", "<mod>65"))).toThrow("modelo 55")
    })
})
