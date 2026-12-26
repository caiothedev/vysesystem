import { isValidAccessKey } from "@/_lib/invoices/rules"
import { isValidGtin, toCents, toQuantity } from "@/_lib/schemas"
import { ImportFileError, MAX_IMPORT_ROWS } from "./csv"

// Leitura do XML da NF-e de compra (modelo 55, layout 4.00). O XML segue um esquema fixo da SEFAZ, então bastam
// buscas por tag: não há biblioteca de XML no projeto. DTD e entidades próprias são recusadas

export type NfeItem = {
    line: number
    name: string
    barcode?: string
    ncm: string
    icmsOrigin: number
    unit: string
    quantity: number
    // Custo de aquisição: produto - desconto + frete, seguro, outras despesas, IPI e ICMS-ST
    unitCost: number
    total: number
    error?: string
}

export type NfeInvoice = {
    key: string
    number: string
    supplierCnpj: string
    supplierName: string
    total: number
    items: NfeItem[]
    duplicates: { dueDate: string, amount: number }[]
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }

function decode(text: string) {
    return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, entity: string) => {
        if (entity.startsWith("#")) {
            const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
            return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
        }
        return ENTITIES[entity.toLowerCase()] ?? match
    })
}

// Conteúdo de cada <tag>, com ou sem prefixo de namespace e atributos
function blocks(xml: string, tag: string): { attributes: string, content: string }[] {
    const pattern = new RegExp(`<(?:\\w+:)?${tag}(\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, "g")
    return [...xml.matchAll(pattern)].map(match => ({ attributes: match[1] ?? "", content: match[2] }))
}

function block(xml: string, tag: string) {
    return blocks(xml, tag)[0]?.content ?? ""
}

function text(xml: string, tag: string) {
    return decode(block(xml, tag)).trim()
}

function number(xml: string, tag: string) {
    const value = Number(text(xml, tag))
    return Number.isFinite(value) ? value : 0
}

export function parseNfe(xml: string): NfeInvoice {
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ImportFileError("XML inválido: a NF-e não tem DOCTYPE")
    const invoice = blocks(xml, "infNFe")[0]
    if (!invoice) throw new ImportFileError("O arquivo não é o XML de uma NF-e")

    const key = invoice.attributes.match(/Id\s*=\s*["']NFe(\d{44})["']/)?.[1] ?? ""
    if (!isValidAccessKey(key)) throw new ImportFileError("A chave de acesso da NF-e é inválida")
    if (text(invoice.content, "mod") !== "55") throw new ImportFileError("Só o XML de NF-e (modelo 55) pode ser importado")

    const issuer = block(invoice.content, "emit")
    const details = blocks(invoice.content, "det")
    if (details.length === 0) throw new ImportFileError("A NF-e não tem produtos")
    if (details.length > MAX_IMPORT_ROWS) throw new ImportFileError(`A NF-e tem mais de ${MAX_IMPORT_ROWS} itens`)

    const items = details.map(({ content }, index): NfeItem => {
        const product = block(content, "prod")
        const taxes = block(content, "imposto")
        const quantity = toQuantity(number(product, "qCom"))
        const total = toCents(
            number(product, "vProd") - number(product, "vDesc") + number(product, "vFrete") + number(product, "vSeg") + number(product, "vOutro")
            + number(block(taxes, "IPI"), "vIPI") + number(block(taxes, "ICMS"), "vICMSST"),
        )
        const barcode = text(product, "cEAN")
        // Mercadoria importada diretamente pelo fornecedor (1 e 6) vira "adquirida no mercado interno" (2 e 7) na revenda
        const origin = number(block(taxes, "ICMS"), "orig")

        return {
            line: index + 1,
            name: text(product, "xProd"),
            // "SEM GTIN" quando o produto não tem código de barras
            barcode: isValidGtin(barcode) ? barcode : undefined,
            ncm: text(product, "NCM"),
            icmsOrigin: origin === 1 || origin === 6 ? origin + 1 : origin,
            unit: text(product, "uCom").toUpperCase().slice(0, 6) || "UN",
            quantity,
            unitCost: quantity > 0 ? toCents(total / quantity) : 0,
            total,
            error: quantity > 0 ? undefined : "Quantidade inválida na nota",
        }
    })

    return {
        key,
        number: text(block(invoice.content, "ide"), "nNF"),
        supplierCnpj: text(issuer, "CNPJ"),
        supplierName: text(issuer, "xNome"),
        total: number(block(invoice.content, "total"), "vNF"),
        items,
        duplicates: blocks(block(invoice.content, "cobr"), "dup")
            .map(({ content }) => ({ dueDate: text(content, "dVenc"), amount: toCents(number(content, "vDup")) }))
            .filter(duplicate => /^\d{4}-\d{2}-\d{2}$/.test(duplicate.dueDate) && duplicate.amount > 0),
    }
}
