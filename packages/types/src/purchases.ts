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
    notes?: string
    total: number
    status: PurchaseStatus
    userName?: string
    createdAt: string
    items: PurchaseItem[]
}