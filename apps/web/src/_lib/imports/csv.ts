import { allowsFraction, isValidGtin, toCents, toQuantity } from "@/_lib/schemas"

// Leitura de planilhas de produtos em CSV. Aceita ; , ou tabulação, vírgula ou ponto decimal e os nomes de coluna
// mais comuns. Sem dependência do banco, para os testes unitários cobrirem

export type CsvProduct = {
    line: number
    error?: string
    name: string
    code?: number
    barcode?: string
    unit?: string
    finalPrice?: number
    unitCost?: number
    quantity?: number
    minStock?: number
    weight?: number
    ncm?: string
}

type Column = Exclude<keyof CsvProduct, "line" | "error">

// Cabeçalhos já sem acento, minúsculos e só com letras
const HEADERS: Record<Column, string[]> = {
    name: ["nome", "produto", "descricao", "name"],
    code: ["codigo", "cod", "codigointerno", "code"],
    barcode: ["codigodebarras", "codigobarras", "codbarras", "ean", "gtin", "eangtin", "barcode"],
    unit: ["unidade", "un", "und", "unid", "unit"],
    finalPrice: ["precodevenda", "precovenda", "preco", "valor", "precofinal", "price"],
    unitCost: ["custo", "custounitario", "precodecusto", "precocusto", "cost"],
    quantity: ["estoque", "quantidade", "qtd", "qtde", "saldo", "stock"],
    minStock: ["estoqueminimo", "minimo", "estmin"],
    weight: ["peso", "pesokg", "weight"],
    ncm: ["ncm"],
}

export const MAX_IMPORT_ROWS = 2000

export class ImportFileError extends Error {}

function normalizeHeader(text: string) {
    return text.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase()
}

// Separador mais frequente no cabeçalho, fora de aspas
function detectDelimiter(text: string) {
    const header = text.slice(0, text.search(/[\r\n]|$/)).replace(/"[^"]*"/g, "")
    const count = (char: string) => header.split(char).length
    return [";", "\t", ","].reduce((best, char) => count(char) > count(best) ? char : best)
}

export function parseCsv(text: string): { line: number, cells: string[] }[] {
    const source = text.replace(/^\uFEFF/, "")
    const delimiter = detectDelimiter(source)
    const rows: { line: number, cells: string[] }[] = []
    let cells: string[] = []
    let cell = ""
    let quoted = false
    let line = 1
    let rowLine = 1

    const endRow = () => {
        cells.push(cell)
        if (cells.some(value => value.trim() !== "")) rows.push({ line: rowLine, cells })
        cells = []
        cell = ""
    }

    for (let i = 0; i < source.length; i++) {
        const char = source[i]
        if (char === "\n") line++
        if (quoted) {
            if (char !== '"') cell += char
            else if (source[i + 1] === '"') { cell += '"'; i++ }
            else quoted = false
        } else if (char === '"' && cell.trim() === "") {
            cell = ""
            quoted = true
        } else if (char === delimiter) {
            cells.push(cell)
            cell = ""
        } else if (char === "\n") {
            endRow()
            rowLine = line
        } else if (char !== "\r") {
            cell += char
        }
    }
    if (quoted) throw new ImportFileError(`Aspas abertas e não fechadas a partir da linha ${rowLine}`)
    endRow()
    return rows
}

// "1.234,56", "1234.56", "R$ 12,50" e "12" viram número; texto inválido vira NaN.
// Só com pontos, "1.234" é ambíguo: vale milhar quando todos os grupos têm 3 dígitos (padrão brasileiro),
// exceto "0.350", que só pode ser decimal
export function parseDecimal(text: string): number {
    const clean = text.replace(/R\$|\s/g, "")
    if (!/^-?[\d.,]+$/.test(clean)) return NaN
    if (clean.includes(",")) {
        // "1,234.56" (padrão americano): o último separador é o decimal
        if (clean.lastIndexOf(".") > clean.lastIndexOf(",")) return Number(clean.replace(/,/g, ""))
        return Number(clean.replace(/\./g, "").replace(",", "."))
    }
    if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(clean)) return Number(clean.replace(/\./g, ""))
    return Number(clean)
}

export function readCsvProducts(text: string): CsvProduct[] {
    const [header, ...rows] = parseCsv(text)
    if (!header) throw new ImportFileError("O arquivo está vazio")

    const names = header.cells.map(normalizeHeader)
    const columns = new Map<Column, number>()
    for (const [column, aliases] of Object.entries(HEADERS) as [Column, string[]][]) {
        const index = names.findIndex(name => aliases.includes(name))
        if (index >= 0) columns.set(column, index)
    }
    if (!columns.has("name") || !columns.has("finalPrice")) {
        throw new ImportFileError("A primeira linha precisa ter pelo menos as colunas Nome e Preço de venda")
    }
    if (rows.length === 0) throw new ImportFileError("O arquivo só tem o cabeçalho")
    if (rows.length > MAX_IMPORT_ROWS) throw new ImportFileError(`O arquivo tem ${rows.length} linhas; importe até ${MAX_IMPORT_ROWS} por vez`)

    return rows.map(({ line, cells }) => {
        const errors: string[] = []
        const read = (column: Column) => {
            const index = columns.get(column)
            return index === undefined ? "" : (cells[index] ?? "").trim()
        }
        const number = (column: Column, label: string, round: (value: number) => number, max = 999_999) => {
            const value = read(column)
            if (!value) return undefined
            const parsed = parseDecimal(value)
            if (Number.isNaN(parsed) || parsed < 0 || parsed > max) {
                errors.push(`${label} inválido: "${value}"`)
                return undefined
            }
            return round(parsed)
        }

        const name = read("name")
        if (!name) errors.push("Nome vazio")

        const codeText = read("code")
        const code = codeText ? Number(codeText) : undefined
        if (code !== undefined && !(Number.isInteger(code) && code > 0 && code < 1_000_000_000)) errors.push(`Código inválido: "${codeText}"`)

        const barcode = read("barcode").replace(/\s/g, "") || undefined
        if (barcode && !isValidGtin(barcode)) {
            // O Excel troca números longos por notação científica ao salvar o CSV
            errors.push(/e\+/i.test(barcode)
                ? "Código de barras em notação científica: formate a coluna como texto na planilha"
                : `Código de barras inválido: "${barcode}"`)
        }

        const unit = read("unit").toUpperCase() || undefined
        if (unit && unit.length > 6) errors.push(`Unidade inválida: "${unit}"`)

        const ncm = read("ncm").replace(/\D/g, "") || undefined
        if (ncm && ncm.length !== 8) errors.push("NCM deve ter 8 dígitos")

        const finalPrice = number("finalPrice", "Preço de venda", toCents, 9_999_999_999)
        if (finalPrice === undefined && !read("finalPrice")) errors.push("Preço de venda vazio")
        const unitCost = number("unitCost", "Custo", toCents, 9_999_999_999)
        const quantity = number("quantity", "Estoque", toQuantity)
        const minStock = number("minStock", "Estoque mínimo", toQuantity)
        const weight = number("weight", "Peso", toQuantity)
        if (quantity !== undefined && !allowsFraction(unit) && !Number.isInteger(quantity)) {
            errors.push(`Estoque deve ser inteiro para a unidade ${unit ?? "UN"}`)
        }

        return { line, error: errors.join("; ") || undefined, name, code, barcode, unit, finalPrice, unitCost, quantity, minStock, weight, ncm }
    })
}
