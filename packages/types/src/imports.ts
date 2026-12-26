export type ProductImportFormat = "csv" | "nfe"

export type ProductImportAction = "create" | "update" | "error"

export type ProductImportRow = {
    // Linha do CSV ou número do item da nota
    line: number
    action: ProductImportAction
    name: string
    code?: number
    barcode?: string
    unit: string
    // Estoque inicial (CSV, só em produto novo) ou quantidade recebida (NF-e)
    quantity: number
    unitCost: number
    finalPrice: number
    // Por que a linha não será importada
    error?: string
}

export type ProductImportResult = {
    format: ProductImportFormat
    // false na conferência; true quando os produtos foram gravados
    committed: boolean
    created: number
    updated: number
    errors: number
    rows: ProductImportRow[]
    invoice?: {
        key: string
        number: string
        supplierName: string
        supplierCnpj: string
        total: number
        // A nota já foi importada antes
        alreadyImported: boolean
        // Duplicatas da nota, que viram contas a pagar junto com a entrada
        payables: number
    }
    // Número da entrada de mercadoria criada a partir da nota
    purchaseNumber?: number
}
