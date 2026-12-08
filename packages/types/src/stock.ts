export type StockMovementType =
    | "SALE"
    | "SALE_CANCELLATION"
    | "SALE_RETURN"
    | "PURCHASE"
    | "PURCHASE_CANCELLATION"
    | "ADJUSTMENT"

// quantity tem sinal: positivo é entrada, negativo é saída
export type StockMovement = {
    id: string
    productId?: string
    productName: string
    type: StockMovementType
    quantity: number
    balanceAfter: number
    reason?: string
    saleId?: string
    purchaseId?: string
    userName?: string
    createdAt: string
}