// Quantidades têm até 3 casas (gramas, mililitros, milímetros)
export function toQuantity(value: number) {
    return Math.round(value * 1000) / 1000
}

// Unidades vendidas por peso, volume ou medida; as outras (UN, CX, PCT...) só aceitam quantidade inteira
export const FRACTIONAL_UNITS = ["KG", "G", "GR", "L", "LT", "ML", "M", "MT", "CM", "M2", "M3"]

export function allowsFraction(unit: string | undefined) {
    return FRACTIONAL_UNITS.includes((unit ?? "UN").trim().toUpperCase())
}

// Quantidade positiva, com no máximo 3 casas e inteira quando a unidade não é fracionada
export function isValidQuantity(quantity: number, unit: string | undefined) {
    return quantity > 0 && toQuantity(quantity) === quantity && (allowsFraction(unit) || Number.isInteger(quantity))
}

// Preço x quantidade em centavos, com inteiros: em ponto flutuante 10,50 x 0,350 viraria 3,67 em vez de 3,68
export function lineTotal(unitPrice: number, quantity: number) {
    return Math.round((Math.round(unitPrice * 100) * Math.round(quantity * 1000)) / 1000) / 100
}

const quantityFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 })

// "3 un", "0,35 kg"
export function formatQuantity(quantity: number, unit?: string) {
    const text = quantityFormatter.format(quantity)
    return unit ? `${text} ${unit.toLowerCase()}` : text
}

// Quantas unidades de venda há na lista: itens por peso contam como 1, para "3 itens" não virar "2,35 itens"
export function countUnits(items: { quantity: number, unit?: string }[]) {
    return items.reduce((sum, item) => sum + (allowsFraction(item.unit) ? 1 : item.quantity), 0)
}
