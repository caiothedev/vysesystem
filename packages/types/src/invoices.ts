export type InvoiceStatus = "PROCESSING" | "AUTHORIZED" | "REJECTED" | "CANCELLED"
export type FiscalEnvironment = "HOMOLOGATION" | "PRODUCTION"
export type TaxRegime = "SIMPLES_NACIONAL" | "SIMPLES_NACIONAL_EXCESSO" | "REGIME_NORMAL"

// NFC-e (modelo 65) de uma venda
export type Invoice = {
    id: string
    saleId: string
    provider: string
    environment: FiscalEnvironment
    status: InvoiceStatus
    attempts: number
    number?: number
    series?: number
    accessKey?: string
    protocol?: string
    xmlUrl?: string
    danfeUrl?: string
    qrCodeUrl?: string
    // Motivo da rejeição, ou aviso do provedor
    message?: string
    cancelReason?: string
    authorizedAt?: string
    cancelledAt?: string
    createdAt: string
    // Até quando a nota autorizada ainda pode ser cancelada
    cancellableUntil?: string
}