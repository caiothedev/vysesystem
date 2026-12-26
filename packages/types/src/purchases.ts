export type PurchaseStatus = "RECEIVED" | "CANCELLED"

export type PurchaseItem = {
    productId?: string
    productName: string
    quantity: number
    unitCost: number
    total: number
}

export type Purchase = {
    id: string
    number: number
    supplierId?: string
    supplierName: string
    invoiceNumber?: string
    // Chave de acesso, quando a entrada veio do XML da NF-e
    invoiceKey?: string
    notes?: string
    total: number
    status: PurchaseStatus
    userName?: string
    createdAt: string
    items: PurchaseItem[]
}