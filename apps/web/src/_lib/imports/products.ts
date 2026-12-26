import "server-only"
import type { ProductImportResult, ProductImportRow } from "@vysesystem/types"
import type { z } from "zod"
import type { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { lockCompany } from "@/_lib/counters"
import { insertPurchase } from "@/_lib/create-purchase"
import { parseDateOnly } from "@/_lib/dates"
import { HttpError } from "@/_lib/errors"
import { allowsFraction, barcodeVariants, type importProductsSchema, isValidQuantity, toCents } from "@/_lib/schemas"
import { moveStock } from "@/_lib/stock"
import { ImportFileError, readCsvProducts } from "./csv"
import { parseNfe } from "./nfe"

type Tx = Prisma.TransactionClient
type Options = z.output<typeof importProductsSchema>

const productSelect = { id: true, code: true, name: true, barcode: true, unit: true, ncm: true, finalPrice: true, unitCost: true, quantityInStock: true } satisfies Prisma.ProductSelect
type ExistingProduct = Prisma.ProductGetPayload<{ select: typeof productSelect }>

const nameKey = (name: string) => name.trim().toLowerCase()

// Produtos da empresa indexados pelo que a planilha ou a nota pode trazer
async function loadCatalog(tx: Tx, companyId: string) {
    const products = await tx.product.findMany({ where: { companyId }, select: productSelect })
    const byCode = new Map(products.map(product => [product.code, product]))
    const byBarcode = new Map(products.flatMap(product => product.barcode ? [[product.barcode, product] as const] : []))
    const byName = new Map(products.map(product => [nameKey(product.name), product]))
    return {
        nextCode: products.reduce((max, product) => Math.max(max, product.code), 0) + 1,
        findByCode: (code: number | undefined) => code === undefined ? undefined : byCode.get(code),
        findByBarcode: (barcode: string | undefined) => barcodeVariants(barcode ?? "").map(value => byBarcode.get(value)).find(Boolean),
        findByName: (name: string) => byName.get(nameKey(name)),
    }
}

function countRows(rows: ProductImportRow[]) {
    const count = (action: ProductImportRow["action"]) => rows.filter(row => row.action === action).length
    return { created: count("create"), updated: count("update"), errors: count("error") }
}

// Confere (commit: false) ou grava. As linhas com erro ficam de fora; as outras entram todas ou nenhuma
export async function importProducts(tx: Tx, ctx: AccessContext, options: Options): Promise<ProductImportResult> {
    // Trava a empresa: dois envios simultâneos do mesmo arquivo não criam produtos repetidos
    if (options.commit) await lockCompany(tx, ctx.companyId)
    try {
        return options.format === "csv" ? await importCsv(tx, ctx, options) : await importNfe(tx, ctx, options)
    } catch (error) {
        if (error instanceof ImportFileError) throw new HttpError(error.message, 400)
        throw error
    }
}

async function importCsv(tx: Tx, ctx: AccessContext, { content, commit }: Options): Promise<ProductImportResult> {
    const parsed = readCsvProducts(content)
    const catalog = await loadCatalog(tx, ctx.companyId)
    // Códigos escritos na planilha não podem ser dados a outro produto novo dela
    const reservedCodes = new Set(parsed.map(item => item.code))
    const seen = new Map<string, number>()
    const rows: ProductImportRow[] = []
    let nextCode = catalog.nextCode

    for (const item of parsed) {
        const byCode = catalog.findByCode(item.code)
        const byBarcode = catalog.findByBarcode(item.barcode)
        // Sem código nem código de barras na linha, reconhece pelo nome para reimportar não duplicar o cadastro
        const existing: ExistingProduct | undefined = byCode ?? byBarcode ?? (item.code === undefined && !item.barcode ? catalog.findByName(item.name) : undefined)

        let error = item.error
        if (!error && byBarcode && byBarcode !== byCode && item.code !== undefined) {
            error = `O código de barras já é do produto ${byBarcode.code} - ${byBarcode.name}`
        }
        const unit = item.unit ?? existing?.unit ?? "UN"
        if (!error && existing && !allowsFraction(unit) && !existing.quantityInStock.isInteger()) {
            error = `Ajuste o estoque de ${existing.name} para um número inteiro antes de mudar a unidade para ${unit}`
        }

        const keys = [
            existing ? `id:${existing.id}` : "",
            item.code !== undefined ? `code:${item.code}` : "",
            item.barcode ? `barcode:${barcodeVariants(item.barcode).sort().at(-1)}` : "",
            !item.barcode && item.code === undefined ? `name:${nameKey(item.name)}` : "",
        ].filter(Boolean)
        const repeated = keys.map(key => seen.get(key)).find(line => line !== undefined)
        if (!error && repeated !== undefined) error = `Produto repetido (mesmo da linha ${repeated})`
        if (!error) keys.forEach(key => seen.set(key, item.line))

        let code = item.code ?? existing?.code
        if (!error && code === undefined) {
            while (reservedCodes.has(nextCode)) nextCode++
            code = nextCode++
        }

        rows.push({
            line: item.line,
            action: error ? "error" : existing ? "update" : "create",
            name: item.name,
            code,
            barcode: item.barcode ?? existing?.barcode ?? undefined,
            unit,
            quantity: existing ? 0 : item.quantity ?? 0,
            unitCost: item.unitCost ?? Number(existing?.unitCost ?? 0),
            finalPrice: item.finalPrice ?? 0,
            error,
        })
        if (!commit || error) continue

        // Coluna ausente ou célula vazia não apaga o que já está cadastrado
        const optional = {
            ...(item.barcode ? { barcode: item.barcode } : {}),
            ...(item.unit ? { unit: item.unit } : {}),
            ...(item.unitCost !== undefined ? { unitCost: item.unitCost } : {}),
            ...(item.minStock !== undefined ? { minStock: item.minStock } : {}),
            ...(item.weight !== undefined ? { weight: item.weight } : {}),
            ...(item.ncm ? { ncm: item.ncm } : {}),
        }
        if (existing) {
            await tx.product.update({ where: { id: existing.id }, data: { ...optional, name: item.name, finalPrice: item.finalPrice! } })
        } else {
            const created = await tx.product.create({
                data: { unitCost: 0, ...optional, companyId: ctx.companyId, code: code!, name: item.name, finalPrice: item.finalPrice! },
            })
            if (item.quantity) await moveStock(tx, ctx, { productId: created.id, delta: item.quantity, type: "ADJUSTMENT", reason: "Estoque inicial (importação)" })
        }
    }

    const counts = countRows(rows)
    if (commit) {
        if (counts.created + counts.updated === 0) throw new HttpError("Nenhuma linha válida para importar", 400)
        await recordAudit(tx, ctx, {
            action: "PRODUCTS_IMPORTED",
            entity: "Product",
            summary: `Importação de planilha: ${counts.created} produtos criados e ${counts.updated} atualizados`,
            details: counts,
        })
    }
    return { format: "csv", committed: commit, ...counts, rows }
}

async function importNfe(tx: Tx, ctx: AccessContext, { content, commit, markupPercent, registerPurchase }: Options): Promise<ProductImportResult> {
    const nfe = parseNfe(content)
    const company = await tx.company.findUniqueOrThrow({ where: { id: ctx.companyId }, select: { cnpj: true } })
    if (company.cnpj && company.cnpj === nfe.supplierCnpj) throw new HttpError("Esta nota foi emitida pela própria empresa. Importe a nota do fornecedor.", 400)

    const alreadyImported = await tx.purchase.count({ where: { companyId: ctx.companyId, invoiceKey: nfe.key } }) > 0
    if (commit && registerPurchase && alreadyImported) throw new HttpError(`A nota ${nfe.number} já foi importada`, 409)

    const catalog = await loadCatalog(tx, ctx.companyId)
    let nextCode = catalog.nextCode
    const rows: ProductImportRow[] = []
    // O mesmo produto pode vir em mais de um item da nota (lotes diferentes): só o primeiro cria o cadastro
    const createdInFile = new Map<string, { id: string, code: number, name: string, unit: string, finalPrice: number }>()
    const purchaseItems: { product: { id: string, name: string, unit: string }, quantity: number, unitCost: number, total: number }[] = []

    for (const item of nfe.items) {
        const existing = catalog.findByBarcode(item.barcode) ?? catalog.findByName(item.name)
        const key = item.barcode ?? nameKey(item.name)
        const earlier = createdInFile.get(key)
        const unit = existing?.unit ?? earlier?.unit ?? item.unit
        const finalPrice = existing ? Number(existing.finalPrice) : earlier?.finalPrice ?? toCents(item.unitCost * (1 + markupPercent / 100))

        let error = item.error
        if (!error && !item.name) error = "Produto sem nome na nota"
        if (!error && registerPurchase && !isValidQuantity(item.quantity, unit)) {
            error = `Quantidade ${item.quantity.toLocaleString("pt-BR")} ${item.unit} não cabe em um produto controlado em ${unit}`
        }

        const code = existing?.code ?? earlier?.code ?? (error ? undefined : nextCode++)
        rows.push({
            line: item.line,
            action: error ? "error" : existing || earlier ? "update" : "create",
            name: existing?.name ?? item.name,
            code,
            barcode: item.barcode ?? existing?.barcode ?? undefined,
            unit,
            quantity: registerPurchase ? item.quantity : 0,
            unitCost: item.unitCost,
            finalPrice,
            error,
        })
        if (error) continue

        let product: { id: string, name: string, unit: string }
        if (existing) {
            product = existing
            if (commit) {
                await tx.product.update({
                    where: { id: existing.id },
                    data: {
                        unitCost: item.unitCost,
                        // Completa o que falta no cadastro, sem trocar o que já foi preenchido
                        ...(!existing.ncm && item.ncm.length === 8 ? { ncm: item.ncm } : {}),
                        ...(!existing.barcode && item.barcode ? { barcode: item.barcode } : {}),
                    },
                })
            }
        } else if (earlier) {
            product = earlier
        } else {
            const id = commit
                ? (await tx.product.create({
                    data: {
                        companyId: ctx.companyId,
                        code: code!,
                        name: item.name,
                        barcode: item.barcode,
                        unit,
                        finalPrice,
                        unitCost: item.unitCost,
                        ncm: item.ncm.length === 8 ? item.ncm : "",
                        icmsOrigin: item.icmsOrigin,
                    },
                })).id
                : ""
            product = { id, name: item.name, unit }
            createdInFile.set(key, { ...product, code: code!, finalPrice })
        }
        purchaseItems.push({ product, quantity: item.quantity, unitCost: item.unitCost, total: item.total })
    }

    const counts = countRows(rows)
    let purchaseNumber: number | undefined
    if (commit) {
        // Entrada pela metade deixaria o estoque e as contas a pagar diferentes da nota
        if (registerPurchase && counts.errors > 0) throw new HttpError("Corrija os itens com erro antes de registrar a entrada da nota", 400)
        if (purchaseItems.length === 0) throw new HttpError("Nenhum item válido para importar", 400)

        if (registerPurchase) {
            const supplier = await tx.supplier.findFirst({ where: { companyId: ctx.companyId, cnpj: nfe.supplierCnpj } })
                ?? await tx.supplier.create({ data: { companyId: ctx.companyId, name: nfe.supplierName || nfe.supplierCnpj, cnpj: nfe.supplierCnpj || null } })
            const purchase = await insertPurchase(tx, ctx, {
                supplier,
                items: purchaseItems,
                invoiceNumber: nfe.number,
                invoiceKey: nfe.key,
                updateCost: true,
                duplicates: nfe.duplicates.map(({ dueDate, amount }) => ({ dueDate: parseDateOnly(dueDate), amount })),
            })
            purchaseNumber = purchase.number
        }
        await recordAudit(tx, ctx, {
            action: "PRODUCTS_IMPORTED",
            entity: "Product",
            summary: `Importação da NF-e ${nfe.number} de ${nfe.supplierName}: ${counts.created} produtos criados e ${counts.updated} atualizados`,
            details: { ...counts, invoiceKey: nfe.key, ...(purchaseNumber ? { purchaseNumber } : {}) },
        })
    }

    return {
        format: "nfe",
        committed: commit,
        ...counts,
        rows,
        invoice: {
            key: nfe.key,
            number: nfe.number,
            supplierName: nfe.supplierName,
            supplierCnpj: nfe.supplierCnpj,
            total: nfe.total,
            alreadyImported,
            payables: nfe.duplicates.length,
        },
        purchaseNumber,
    }
}
