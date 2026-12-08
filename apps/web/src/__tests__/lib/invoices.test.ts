import { describe, expect, it } from "vitest"
import { allocateDiscount, buildAccessKey, cancellableUntil, invoiceProblems, isValidAccessKey, mod11 } from "@/_lib/invoices/rules"
import { fromFocusResponse, toFocusPayload } from "@/_lib/invoices/providers/focusnfe"
import type { NfceDocument } from "@/_lib/invoices/providers/types"

describe("chave de acesso", () => {
    it("calcula o dígito verificador por módulo 11", () => {
        // Chave de exemplo do Manual de Orientação do Contribuinte, sem o DV
        expect(mod11("5206043300991100250655012000000780026730161")).toBe(5)
    })

    it("monta os 44 dígitos na ordem do leiaute e valida", () => {
        const key = buildAccessKey({
            uf: "BA",
            issuedAt: new Date("2026-12-08T12:00:00Z"),
            cnpj: "59949612000178",
            series: 1,
            number: 42,
            randomCode: 12345678,
        })
        expect(key).toHaveLength(44)
        expect(key.slice(0, 2)).toBe("29")
        expect(key.slice(2, 6)).toBe("2612")
        expect(key.slice(6, 20)).toBe("59949612000178")
        expect(key.slice(20, 22)).toBe("65")
        expect(key.slice(22, 25)).toBe("001")
        expect(key.slice(25, 34)).toBe("000000042")
        expect(key.slice(34, 35)).toBe("1")
        expect(key.slice(35, 43)).toBe("12345678")
        expect(isValidAccessKey(key)).toBe(true)
        expect(isValidAccessKey(`${key.slice(0, 43)}${(Number(key[43]) + 1) % 10}`)).toBe(false)
    })

    it("recusa UF desconhecida", () => {
        expect(() => buildAccessKey({ uf: "XX", issuedAt: new Date(), cnpj: "1", series: 1, number: 1, randomCode: 1 })).toThrow()
    })
})

describe("allocateDiscount", () => {
    it("divide proporcionalmente e a soma bate com o desconto", () => {
        const shares = allocateDiscount([10, 20, 30.33], 10)
        expect(shares.reduce((sum, value) => Math.round((sum + value) * 100) / 100, 0)).toBe(10)
        expect(shares[0]).toBeCloseTo(1.65, 2)
    })

    it("sem desconto, tudo zero", () => {
        expect(allocateDiscount([5, 5], 0)).toEqual([0, 0])
    })
})

describe("invoiceProblems", () => {
    const company = { cnpj: "59949612000178", uf: "BA", stateRegistration: "123", taxRegime: "SIMPLES_NACIONAL" as const }
    const product = { ncm: "18063210", cfop: "5102", icmsSituation: "102" }

    it("aceita empresa e itens completos", () => {
        expect(invoiceProblems(company, [{ productName: "Chocolate", product }])).toEqual([])
    })

    it("aponta o que falta na empresa e nos produtos", () => {
        const problems = invoiceProblems(
            { cnpj: "", uf: "", stateRegistration: "", taxRegime: "REGIME_NORMAL" },
            [
                { productName: "Sem NCM", product: { ...product, ncm: "" } },
                { productName: "Excluído", product: null },
            ],
        )
        expect(problems).toContain("Cadastre o CNPJ da empresa")
        expect(problems).toContain("Informe a UF da empresa")
        expect(problems).toContain('Informe o NCM do produto "Sem NCM"')
        expect(problems.some(problem => problem.includes("CSOSN") || problem.includes("situação de ICMS 102"))).toBe(true)
        expect(problems.some(problem => problem.includes("Excluído"))).toBe(true)
    })
})

describe("cancellableUntil", () => {
    it("vale 30 minutos depois da autorização e só para notas autorizadas", () => {
        const authorizedAt = new Date("2026-12-08T12:00:00Z")
        expect(cancellableUntil({ status: "AUTHORIZED", authorizedAt })?.toISOString()).toBe("2026-12-08T12:30:00.000Z")
        expect(cancellableUntil({ status: "CANCELLED", authorizedAt })).toBeNull()
    })
})

const document: NfceDocument = {
    reference: "vyse-1-1",
    issuedAt: new Date("2026-12-08T12:00:00Z"),
    issuer: { cnpj: "59949612000178", name: "Empresa", stateRegistration: "123", uf: "BA", taxRegime: "SIMPLES_NACIONAL" },
    customer: { name: "Fulano", cpf: "12345678909" },
    items: [{
        number: 1, code: "7", description: "Café", ncm: "09012100", cfop: "5102", unit: "UN",
        quantity: 2, unitPrice: 18.9, gross: 37.8, discount: 1.8, icmsOrigin: 0, icmsSituation: "102",
    }],
    payments: [{ code: "01", amount: 50 }],
    change: 14,
    total: 36,
}

describe("Focus NFe", () => {
    it("traduz a NFC-e para o corpo da API", () => {
        const payload = toFocusPayload(document)
        expect(payload).toMatchObject({
            cnpj_emitente: "59949612000178",
            presenca_comprador: 1,
            cpf_destinatario: "12345678909",
            valor_troco: 14,
            formas_pagamento: [{ forma_pagamento: "01", valor_pagamento: 50 }],
        })
        expect(payload.items[0]).toMatchObject({ codigo_ncm: "09012100", valor_bruto: 37.8, valor_desconto: 1.8, icms_situacao_tributaria: "102" })
    })

    it("lê a autorização com os caminhos absolutos", () => {
        const result = fromFocusResponse({
            status: "autorizado",
            numero: "15",
            serie: "1",
            chave_nfe: "NFe29261259949612000178650010000000151123456780",
            protocolo: "129260000000001",
            caminho_xml_nota_fiscal: "/arquivos/nota.xml",
        }, true, "https://homologacao.focusnfe.com.br")
        expect(result).toMatchObject({
            status: "AUTHORIZED",
            number: 15,
            series: 1,
            accessKey: "29261259949612000178650010000000151123456780",
            xmlUrl: "https://homologacao.focusnfe.com.br/arquivos/nota.xml",
        })
    })

    it("rejeição da SEFAZ e erro de validação viram REJECTED com o motivo", () => {
        expect(fromFocusResponse({ status: "erro_autorizacao", status_sefaz: "778", mensagem_sefaz: "NCM inexistente" }, true, "https://x"))
            .toMatchObject({ status: "REJECTED", message: "778 - NCM inexistente" })
        expect(fromFocusResponse({ codigo: "requisicao_invalida", mensagem: "CNPJ do emitente não autorizado" }, false, "https://x"))
            .toMatchObject({ status: "REJECTED", message: "CNPJ do emitente não autorizado" })
    })
})