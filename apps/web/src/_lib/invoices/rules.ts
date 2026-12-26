// Regras da NFC-e (modelo 65) sem dependência do banco: chave de acesso, rateio do desconto, códigos de pagamento
// e conferência dos dados antes do envio. Ficam aqui para os testes unitários as cobrirem sem Postgres.
import type { InvoiceStatus, PaymentMethod, TaxRegime } from "@vysesystem/types"

// Prazo de cancelamento da NFC-e na maioria das UFs. Algumas aceitam mais, mas usar o menor evita
// mandar à SEFAZ um pedido que ela vai recusar
export const CANCEL_WINDOW_MINUTES = 30

export function cancellableUntil(invoice: { status: InvoiceStatus, authorizedAt: Date | null }): Date | null {
    if (invoice.status !== "AUTHORIZED" || !invoice.authorizedAt) return null
    return new Date(invoice.authorizedAt.getTime() + CANCEL_WINDOW_MINUTES * 60_000)
}

// Código IBGE da UF, que abre a chave de acesso
export const UF_CODES: Record<string, string> = {
    RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17",
    MA: "21", PI: "22", CE: "23", RN: "24", PB: "25", PE: "26", AL: "27", SE: "28", BA: "29",
    MG: "31", ES: "32", RJ: "33", SP: "35",
    PR: "41", SC: "42", RS: "43",
    MS: "50", MT: "51", GO: "52", DF: "53",
}

// Dígito verificador da chave: módulo 11 com pesos de 2 a 9, da direita para a esquerda
export function mod11(digits: string): number {
    let sum = 0
    let weight = 2
    for (let i = digits.length - 1; i >= 0; i--) {
        sum += Number(digits[i]) * weight
        weight = weight === 9 ? 2 : weight + 1
    }
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
}

type AccessKeyInput = {
    uf: string
    issuedAt: Date
    cnpj: string
    series: number
    number: number
    // Código numérico aleatório de 8 dígitos (cNF)
    randomCode: number
}

// Chave de acesso de 44 dígitos: cUF + AAMM + CNPJ + modelo (65) + série + número + tipo de emissão (1, normal) + cNF + DV
export function buildAccessKey({ uf, issuedAt, cnpj, series, number, randomCode }: AccessKeyInput): string {
    const ufCode = UF_CODES[uf]
    if (!ufCode) throw new Error(`UF inválida: ${uf}`)
    const yearMonth = `${String(issuedAt.getUTCFullYear() % 100).padStart(2, "0")}${String(issuedAt.getUTCMonth() + 1).padStart(2, "0")}`
    const base = [
        ufCode,
        yearMonth,
        cnpj.padStart(14, "0"),
        "65",
        String(series).padStart(3, "0"),
        String(number).padStart(9, "0"),
        "1",
        String(randomCode).padStart(8, "0"),
    ].join("")
    return `${base}${mod11(base)}`
}

export function isValidAccessKey(key: string): boolean {
    return /^\d{44}$/.test(key) && mod11(key.slice(0, 43)) === Number(key[43])
}

// Divide o desconto da venda entre os itens na proporção do valor de cada um, em centavos;
// a sobra do arredondamento fica no último item, para a soma bater exatamente com o desconto
export function allocateDiscount(itemTotals: number[], discount: number): number[] {
    const cents = itemTotals.map(total => Math.round(total * 100))
    const discountCents = Math.round(discount * 100)
    const gross = cents.reduce((sum, value) => sum + value, 0)
    if (discountCents <= 0 || gross === 0) return itemTotals.map(() => 0)

    const shares = cents.map(value => Math.floor((value * discountCents) / gross))
    shares[shares.length - 1] += discountCents - shares.reduce((sum, value) => sum + value, 0)
    return shares.map(value => value / 100)
}

// Forma de pagamento da NFC-e (tag tPag)
export const PAYMENT_CODES: Record<PaymentMethod, string> = {
    MONEY: "01",
    CREDIT_CARD: "03",
    DEBIT_CARD: "04",
    PIX: "17",
    DIGITAL_WALLETS: "18",
    // Crédito Loja
    STORE_CREDIT: "05",
}

// Situações de ICMS que a emissão sabe montar sem calcular imposto destacado:
// Simples Nacional sem crédito (CSOSN) e, no regime normal, isenta, não tributada ou com ST já recolhida (CST)
export const SIMPLES_SITUATIONS = ["102", "103", "300", "400", "500"]
export const NORMAL_SITUATIONS = ["40", "41", "60"]

export function allowedIcmsSituations(regime: TaxRegime): string[] {
    return regime === "REGIME_NORMAL" ? NORMAL_SITUATIONS : SIMPLES_SITUATIONS
}

type IssuerCheck = { cnpj: string, uf: string, stateRegistration: string, taxRegime: TaxRegime }
type ItemCheck = { productName: string, product: { ncm: string, cfop: string, icmsSituation: string } | null }

// Lista o que impede a emissão, em frases para o usuário corrigir no cadastro
export function invoiceProblems(company: IssuerCheck, items: ItemCheck[]): string[] {
    const problems: string[] = []
    if (company.cnpj.length !== 14) problems.push("Cadastre o CNPJ da empresa")
    if (!UF_CODES[company.uf]) problems.push("Informe a UF da empresa")
    if (!company.stateRegistration) problems.push("Informe a inscrição estadual da empresa")

    const allowed = allowedIcmsSituations(company.taxRegime)
    for (const item of items) {
        if (!item.product) {
            problems.push(`O produto "${item.productName}" foi excluído e não pode sair na nota`)
            continue
        }
        if (item.product.ncm.length !== 8) problems.push(`Informe o NCM do produto "${item.productName}"`)
        if (!/^5\d{3}$/.test(item.product.cfop)) problems.push(`O CFOP do produto "${item.productName}" deve ser de venda dentro do estado (5xxx)`)
        if (!allowed.includes(item.product.icmsSituation)) {
            problems.push(`A situação de ICMS ${item.product.icmsSituation} do produto "${item.productName}" não serve para o regime da empresa (use ${allowed.join(", ")})`)
        }
    }
    return problems
}