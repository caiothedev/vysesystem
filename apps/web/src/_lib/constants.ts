import type { PaymentMethod, PurchaseStatus, StockMovementType, WorkShift } from "@vysesystem/types"
export { PASSWORD_MIN_LENGTH } from "@vysesystem/schemas"

export const clientTags: { label: string; value: string }[] = [
    { label: "Frequente", value: "frequent" },
    { label: "Inativo", value: "inactive" },
    { label: "Novo", value: "new" },
]

export const workShifts: { label: string; value: WorkShift }[] = [
    { label: "Manhã", value: "morning" },
    { label: "Tarde", value: "afternoon" },
    { label: "Noite", value: "night" },
    { label: "Integral", value: "full" },
]

export const paymentMethods: { label: string; value: PaymentMethod }[] = [
    { label: "Dinheiro", value: "MONEY" },
    { label: "PIX", value: "PIX" },
    { label: "Cartão de Crédito", value: "CREDIT_CARD" },
    { label: "Cartão de Débito", value: "DEBIT_CARD" },
    { label: "Carteira Digital", value: "DIGITAL_WALLETS" },
    { label: "Fiado", value: "STORE_CREDIT" },
]

export const stockMovementTypes: Record<StockMovementType, string> = {
    SALE: "Venda",
    SALE_CANCELLATION: "Venda cancelada",
    SALE_RETURN: "Devolução de venda",
    PURCHASE: "Entrada de mercadoria",
    PURCHASE_CANCELLATION: "Entrada cancelada",
    ADJUSTMENT: "Ajuste",
}

export const purchaseStatuses: Record<PurchaseStatus, { label: string, className: string }> = {
    RECEIVED: { label: "Recebida", className: "text-green-500" },
    CANCELLED: { label: "Cancelada", className: "text-red-500" },
}

// Motivos comuns de ajuste manual de estoque (atalhos no formulário)
export const stockAdjustmentReasons = ["Inventário", "Avaria", "Perda", "Vencimento", "Devolução de cliente", "Consumo interno"]

export function paymentMethodLabel(method: PaymentMethod): string {
    return paymentMethods.find(item => item.value === method)?.label ?? method
}