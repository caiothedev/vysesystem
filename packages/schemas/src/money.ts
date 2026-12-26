// Arredonda para centavos (2 casas), evitando sobras de ponto flutuante como 0.30000000000000004
export function toCents(value: number) {
    return Math.round(value * 100) / 100
}

export const PAYMENT_METHODS = ["MONEY", "PIX", "CREDIT_CARD", "DEBIT_CARD", "DIGITAL_WALLETS", "STORE_CREDIT"] as const
export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number]