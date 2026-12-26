import type { Company, Sale } from "@vysesystem/types"
import { paymentMethodLabel } from "@/_lib/constants"
import { formatCnpj, formatCurrency, formatDateOnly, formatDateTime } from "@/_lib/format"
import { formatQuantity } from "@/_lib/schemas"

function Line({ label, value, strong }: { label: string, value: string, strong?: boolean }) {
    return (
        <div className={`flex flex-row justify-between gap-2 ${strong ? "font-semibold text-[15px]" : ""}`}>
            <span>{label}</span>
            <span className="text-right whitespace-nowrap">{value}</span>
        </div>
    )
}

const Divider = () => <div className="border-t border-dashed border-black my-2" />

// Chave em grupos de 4 dígitos, como no DANFE
const groupKey = (key: string) => key.replace(/(\d{4})(?=\d)/g, "$1 ")

// Cupom no formato de bobina térmica (80 mm). Com NFC-e autorizada, traz os dados da nota (número, chave e protocolo)
// para consulta; o DANFE oficial, com QR Code, é o do provedor de emissão
export default function Receipt({ sale, company }: { sale: Sale, company: Company | null }) {
    const invoice = sale.invoice?.status === "AUTHORIZED" ? sale.invoice : undefined
    return (
        <article className="receipt w-[72mm] mx-auto p-3 bg-white text-black text-[12px] leading-snug font-mono">
            <header className="text-center flex flex-col gap-0.5">
                <strong className="text-[14px]">{company?.name ?? "Vysesystem"}</strong>
                {company?.cnpj && <span>CNPJ {formatCnpj(company.cnpj)}</span>}
                {company?.address && <span>{company.address}</span>}
                {company?.phone && <span>Tel. {company.phone}</span>}
            </header>
            <Divider />
            <div className="text-center font-semibold">
                {invoice ? "DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA" : "CUPOM NÃO FISCAL"}
            </div>
            {invoice?.environment === "HOMOLOGATION" && (
                <div className="text-center font-semibold">EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</div>
            )}
            <Line label={`Venda nº ${sale.number ?? "-"}`} value={formatDateTime(sale.createdAt)} />
            {sale.customerName && <div>Cliente: {sale.customerName}</div>}
            {sale.cashierName && <div>Vendedor: {sale.cashierName}</div>}
            <Divider />
            {sale.items.map((item, index) => (
                <div key={item.id ?? index} className="mb-1">
                    <div>{item.productName}</div>
                    <Line label={`${formatQuantity(item.quantity, item.unit)} x ${formatCurrency(item.unitPrice)}`} value={formatCurrency(item.total)} />
                    {(item.returnedQuantity ?? 0) > 0 && <div className="pl-2">({formatQuantity(item.returnedQuantity ?? 0)} devolvido)</div>}
                </div>
            ))}
            <Divider />
            <Line label="Subtotal" value={formatCurrency(sale.subtotal)} />
            {(sale.discount ?? 0) > 0 && <Line label="Desconto" value={`- ${formatCurrency(sale.discount ?? 0)}`} />}
            <Line label="TOTAL" value={formatCurrency(sale.total)} strong />
            <Divider />
            {sale.status === "PENDING" ? (
                <Line label="Pagamento previsto" value={paymentMethodLabel(sale.paymentMethod)} />
            ) : (
                sale.payments.map(payment => (
                    <Line key={payment.method} label={paymentMethodLabel(payment.method)} value={formatCurrency(payment.amount + (payment.method === "MONEY" ? sale.change : 0))} />
                ))
            )}
            {sale.creditDueDate && <Line label="Vencimento do fiado" value={formatDateOnly(sale.creditDueDate)} />}
            {sale.change > 0 && <Line label="Troco" value={formatCurrency(sale.change)} />}
            {sale.refundedTotal > 0 && (
                <>
                    <Divider />
                    <Line label="Devolvido" value={`- ${formatCurrency(sale.refundedTotal)}`} />
                    <Line label="Valor líquido" value={formatCurrency(sale.total - sale.refundedTotal)} strong />
                </>
            )}
            {sale.status !== "COMPLETED" && (
                <div className="text-center font-semibold mt-2">{sale.status === "PENDING" ? "PEDIDO PENDENTE" : "VENDA CANCELADA"}</div>
            )}
            {invoice && (
                <>
                    <Divider />
                    <div className="text-center flex flex-col gap-0.5">
                        <span>NFC-e nº {invoice.number ?? "-"} Série {invoice.series ?? "-"}</span>
                        {invoice.authorizedAt && <span>Emissão: {formatDateTime(invoice.authorizedAt)}</span>}
                        {invoice.protocol && <span>Protocolo de autorização: {invoice.protocol}</span>}
                        {invoice.accessKey && (
                            <>
                                <span>Consulte pela chave de acesso no portal da NFC-e da SEFAZ{company?.uf ? `-${company.uf}` : ""}</span>
                                <span className="break-all">{groupKey(invoice.accessKey)}</span>
                            </>
                        )}
                        {invoice.qrCodeUrl && <span className="break-all">{invoice.qrCodeUrl}</span>}
                        <span>{sale.customerName ? `CONSUMIDOR: ${sale.customerName}` : "CONSUMIDOR NÃO IDENTIFICADO"}</span>
                    </div>
                </>
            )}
            <Divider />
            <footer className="text-center">Obrigado pela preferência!</footer>
        </article>
    )
}