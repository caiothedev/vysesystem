import type { TaxRegime } from "./invoices"

export type Company = {
    id: string
    name: string
    image: string
    cnpj: string
    address: string
    phone: string
    status: "open" | "closed"
    stateRegistration: string
    uf: string
    taxRegime: TaxRegime
    // Maior desconto de uma venda, em % do subtotal (0 a 50)
    maxDiscountPercent: number
    createdAt: string
}
