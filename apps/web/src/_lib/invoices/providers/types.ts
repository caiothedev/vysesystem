import type { FiscalEnvironment, InvoiceStatus, TaxRegime } from "@vysesystem/types"

// NFC-e já montada a partir da venda, no formato neutro que cada provedor traduz para a sua API
export type NfceDocument = {
    // Identificador único da tentativa no provedor
    reference: string
    issuedAt: Date
    // Numeração própria (só para provedores que não numeram sozinhos)
    number?: number
    series?: number
    issuer: {
        cnpj: string
        name: string
        stateRegistration: string
        uf: string
        taxRegime: TaxRegime
    }
    customer?: { name: string, cpf?: string, cnpj?: string }
    items: {
        number: number
        code: string
        // GTIN do produto, se houver
        barcode?: string
        description: string
        ncm: string
        cfop: string
        unit: string
        quantity: number
        unitPrice: number
        gross: number
        discount: number
        icmsOrigin: number
        icmsSituation: string
    }[]
    // Valor entregue em cada forma (o dinheiro inclui o troco)
    payments: { code: string, amount: number }[]
    change: number
    total: number
}

// Resposta do provedor, já no vocabulário do sistema
export type ProviderResult = {
    status: InvoiceStatus
    number?: number
    series?: number
    accessKey?: string
    protocol?: string
    xmlUrl?: string
    danfeUrl?: string
    qrCodeUrl?: string
    message?: string
}

// O provedor não respondeu (rede, tempo esgotado, 5xx): a nota pode ou não ter sido recebida, então ela fica
// "em processamento" até uma consulta pela referência dizer o resultado
export class ProviderUnavailableError extends Error {}

export interface FiscalProvider {
    name: string
    environment: FiscalEnvironment
    // true quando o próprio sistema precisa numerar as notas
    assignsNumber: boolean
    emit(document: NfceDocument): Promise<ProviderResult>
    // Situação atual de uma tentativa (para notas que ficaram em processamento)
    consult(reference: string): Promise<ProviderResult>
    cancel(reference: string, justification: string): Promise<ProviderResult>
}