// GTIN (EAN-8, UPC-A, EAN-13 e DUN-14) com o dígito verificador conferido
export function isValidGtin(value: string) {
    if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(value)) return false
    const digits = [...value].map(Number)
    const check = digits.pop()!
    // Da direita para a esquerda, os pesos alternam 3 e 1
    const sum = digits.reverse().reduce((acc, digit, index) => acc + digit * (index % 2 === 0 ? 3 : 1), 0)
    return (10 - (sum % 10)) % 10 === check
}

// O mesmo produto pode ser lido como UPC-A (12 dígitos) ou EAN-13 com um zero à esquerda, conforme o leitor
export function barcodeVariants(term: string): string[] {
    if (!/^\d{8,14}$/.test(term)) return []
    const variants = [term]
    if (term.length === 12) variants.push(`0${term}`)
    if (term.length === 13 && term.startsWith("0")) variants.push(term.slice(1))
    return variants
}

// Se o que foi digitado ou bipado é exatamente o código interno ou o código de barras do produto
export function matchesProductCode(product: { code: number, barcode?: string }, term: string) {
    return String(product.code) === term || (product.barcode !== undefined && barcodeVariants(term).includes(product.barcode))
}
