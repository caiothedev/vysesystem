import "server-only"
import type { Invoice } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"
import type { AccessContext } from "@/_lib/api"
import { recordAudit } from "@/_lib/audit"
import { getDb } from "@/_lib/db"
import { HttpError } from "@/_lib/errors"
import { toInvoice } from "@/_lib/serializers"
import { PAYMENT_CODES, allocateDiscount, cancellableUntil, invoiceProblems } from "./rules"
import { getFiscalProvider } from "./providers"
import { type FiscalProvider, type NfceDocument, type ProviderResult, ProviderUnavailableError } from "./providers/types"

// Emissão, consulta e cancelamento da NFC-e de uma venda.
// A tentativa é registrada como PROCESSING numa transação (o que barra uma segunda emissão simultânea),
// o provedor é chamado fora dela e o resultado é gravado só se a tentativa ainda for a mesma.

const saleForInvoice = {
    items: { include: { product: true }, orderBy: { id: "asc" } },
    payments: true,
    customer: true,
    invoice: true,
    company: true,
} satisfies Prisma.SaleInclude

type SaleForInvoice = Prisma.SaleGetPayload<{ include: typeof saleForInvoice }>

const DEFAULT_SERIES = 1

export function buildNfceDocument(sale: SaleForInvoice, reference: string, numbering: { number?: number, series?: number }): NfceDocument {
    const discounts = allocateDiscount(sale.items.map(item => Number(item.total)), Number(sale.discount))
    const change = Number(sale.change)
    const customer = sale.customer
    const customerDoc = (value: string | null | undefined, length: number) => {
        const digits = value?.replace(/\D/g, "") ?? ""
        return digits.length === length ? digits : undefined
    }

    return {
        reference,
        issuedAt: new Date(),
        ...numbering,
        issuer: {
            cnpj: sale.company.cnpj,
            name: sale.company.name,
            stateRegistration: sale.company.stateRegistration,
            uf: sale.company.uf,
            taxRegime: sale.company.taxRegime,
        },
        customer: customer
            ? { name: customer.name, cpf: customerDoc(customer.cpf, 11), cnpj: customerDoc(customer.cnpj, 14) }
            : undefined,
        items: sale.items.map((item, index) => ({
            number: index + 1,
            code: String(item.product!.code),
            barcode: item.product!.barcode ?? undefined,
            description: item.productName,
            ncm: item.product!.ncm,
            cfop: item.product!.cfop,
            unit: item.unit,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            gross: Number(item.total),
            discount: discounts[index],
            icmsOrigin: item.product!.icmsOrigin,
            icmsSituation: item.product!.icmsSituation,
        })),
        // O dinheiro gravado na venda já está sem o troco; na nota vai o valor entregue e o troco à parte
        payments: sale.payments.map(payment => ({
            code: PAYMENT_CODES[payment.method],
            amount: Number(payment.amount) + (payment.method === "MONEY" ? change : 0),
        })),
        change,
        total: Number(sale.total),
    }
}

function resultData(result: ProviderResult) {
    return {
        status: result.status,
        number: result.number,
        series: result.series,
        accessKey: result.accessKey,
        protocol: result.protocol,
        xmlUrl: result.xmlUrl,
        danfeUrl: result.danfeUrl,
        qrCodeUrl: result.qrCodeUrl,
        message: result.message ?? null,
        ...(result.status === "AUTHORIZED" ? { authorizedAt: new Date() } : {}),
    }
}

// Grava a resposta da tentativa `reference`, se ela ainda estiver em processamento
async function finishAttempt(ctx: AccessContext, invoiceId: string, reference: string, result: ProviderResult): Promise<Invoice> {
    const invoice = await getDb().$transaction(async (tx) => {
        const { count } = await tx.invoice.updateMany({
            where: { id: invoiceId, reference, status: "PROCESSING" },
            data: resultData(result),
        })
        const saved = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { sale: { select: { number: true } } } })
        if (count > 0 && saved.status === "AUTHORIZED") {
            await recordAudit(tx, ctx, {
                action: "INVOICE_AUTHORIZED",
                entity: "Invoice",
                entityId: saved.id,
                summary: `NFC-e ${saved.number ?? ""} da venda #${saved.sale.number} autorizada`,
                details: { saleId: saved.saleId, accessKey: saved.accessKey, environment: saved.environment },
            })
        }
        return saved
    })
    return toInvoice(invoice)
}

async function callProvider(action: () => Promise<ProviderResult>): Promise<ProviderResult> {
    try {
        return await action()
    } catch (error) {
        if (error instanceof ProviderUnavailableError) {
            return { status: "PROCESSING", message: `${error.message}. Consulte a situação em instantes.` }
        }
        console.error("[NFC-e]", error)
        return { status: "REJECTED", message: "Falha inesperada ao enviar a nota. Tente novamente." }
    }
}

function assertSameProvider(invoice: { provider: string }, provider: FiscalProvider) {
    if (invoice.provider !== provider.name) {
        throw new HttpError(`Esta NFC-e foi emitida pelo provedor "${invoice.provider}", que não está mais configurado`, 409)
    }
}

export async function getSaleInvoice(ctx: AccessContext, saleId: string): Promise<Invoice | null> {
    const sale = await getDb().sale.findFirst({ where: { id: saleId, companyId: ctx.companyId }, include: { invoice: true } })
    if (!sale) throw new HttpError("Venda não encontrada", 404)
    return sale.invoice ? toInvoice(sale.invoice) : null
}

export async function emitInvoice(ctx: AccessContext, saleId: string): Promise<Invoice> {
    const provider = getFiscalProvider()

    const { invoiceId, document } = await getDb().$transaction(async (tx) => {
        // Trava a venda: duas emissões ao mesmo tempo esperam uma pela outra e a segunda vê a nota em processamento
        await tx.$queryRaw`SELECT "id" FROM "Sale" WHERE "id" = ${saleId} AND "companyId" = ${ctx.companyId} FOR UPDATE`
        const sale = await tx.sale.findFirst({ where: { id: saleId, companyId: ctx.companyId }, include: saleForInvoice })
        if (!sale) throw new HttpError("Venda não encontrada", 404)
        if (sale.status !== "COMPLETED") throw new HttpError("Só vendas concluídas podem ter NFC-e", 409)
        if (Number(sale.refundedTotal) > 0) throw new HttpError("Venda com devolução não pode receber NFC-e", 409)

        const current = sale.invoice
        if (current?.status === "AUTHORIZED") throw new HttpError("Esta venda já tem NFC-e autorizada", 409)
        if (current?.status === "PROCESSING") throw new HttpError("A NFC-e desta venda está em processamento. Consulte a situação.", 409)
        if (current?.status === "CANCELLED") throw new HttpError("A NFC-e desta venda foi cancelada e não pode ser reemitida", 409)

        const problems = invoiceProblems(sale.company, sale.items)
        if (problems.length > 0) throw new HttpError(`Corrija antes de emitir: ${problems.join("; ")}`, 422)

        // Sem numeração do provedor, o sistema numera; uma nova tentativa da mesma venda reaproveita o número
        let numbering: { number?: number, series?: number } = {}
        if (provider.assignsNumber) {
            const number = current?.number ?? (await tx.company.update({
                where: { id: ctx.companyId },
                data: { invoiceCounter: { increment: 1 } },
                select: { invoiceCounter: true },
            })).invoiceCounter
            numbering = { number, series: current?.series ?? DEFAULT_SERIES }
        }

        const attempts = (current?.attempts ?? 0) + 1
        const reference = `vyse-${sale.id}-${attempts}`
        const attempt = {
            provider: provider.name,
            environment: provider.environment,
            status: "PROCESSING" as const,
            reference,
            attempts,
            number: numbering.number ?? null,
            series: numbering.series ?? null,
            accessKey: null,
            protocol: null,
            xmlUrl: null,
            danfeUrl: null,
            qrCodeUrl: null,
            message: null,
        }
        const invoice = current
            ? await tx.invoice.update({ where: { id: current.id }, data: attempt })
            : await tx.invoice.create({ data: { ...attempt, companyId: ctx.companyId, saleId: sale.id } })

        return { invoiceId: invoice.id, document: buildNfceDocument(sale, reference, numbering) }
    })

    const result = await callProvider(() => provider.emit(document))
    return finishAttempt(ctx, invoiceId, document.reference, result)
}

// Consulta no provedor uma nota que ficou em processamento (provedor sem resposta, SEFAZ lenta)
export async function syncInvoice(ctx: AccessContext, saleId: string): Promise<Invoice> {
    const invoice = await getDb().invoice.findFirst({ where: { saleId, companyId: ctx.companyId } })
    if (!invoice) throw new HttpError("Esta venda não tem NFC-e", 404)
    if (invoice.status !== "PROCESSING") return toInvoice(invoice)

    const provider = getFiscalProvider()
    assertSameProvider(invoice, provider)
    const result = await callProvider(() => provider.consult(invoice.reference))
    return finishAttempt(ctx, invoice.id, invoice.reference, result)
}

export async function cancelInvoice(ctx: AccessContext, saleId: string, justification: string): Promise<Invoice> {
    const invoice = await getDb().invoice.findFirst({ where: { saleId, companyId: ctx.companyId } })
    if (!invoice) throw new HttpError("Esta venda não tem NFC-e", 404)
    if (invoice.status !== "AUTHORIZED") throw new HttpError("Só uma NFC-e autorizada pode ser cancelada", 409)

    const until = cancellableUntil(invoice)
    if (until && until.getTime() < Date.now()) {
        throw new HttpError("O prazo de cancelamento da NFC-e (30 minutos) acabou. Faça a devolução da venda.", 409)
    }

    const provider = getFiscalProvider()
    assertSameProvider(invoice, provider)

    let result: ProviderResult
    try {
        result = await provider.cancel(invoice.reference, justification)
    } catch (error) {
        if (error instanceof ProviderUnavailableError) throw new HttpError(`${error.message}. Tente cancelar novamente.`, 503)
        throw error
    }
    if (result.status !== "CANCELLED") throw new HttpError(result.message || "A SEFAZ recusou o cancelamento", 422)

    const cancelled = await getDb().$transaction(async (tx) => {
        const { count } = await tx.invoice.updateMany({
            where: { id: invoice.id, status: "AUTHORIZED" },
            data: { status: "CANCELLED", cancelReason: justification, cancelledAt: new Date(), message: result.message ?? null },
        })
        const saved = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { sale: { select: { number: true } } } })
        if (count > 0) {
            await recordAudit(tx, ctx, {
                action: "INVOICE_CANCELLED",
                entity: "Invoice",
                entityId: saved.id,
                summary: `NFC-e ${saved.number ?? ""} da venda #${saved.sale.number} cancelada`,
                details: { saleId: saved.saleId, accessKey: saved.accessKey, justification },
            })
        }
        return saved
    })
    return toInvoice(cancelled)
}