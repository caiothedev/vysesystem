import type { Company, Sale } from "@vysesystem/types"
import { paymentMethodLabel } from "@/_lib/constants"
import { formatCnpj, formatCurrency, formatDateTime } from "@/_lib/format"

function Line({ label, value, strong }: { label: string, value: string, strong?: boolean }) {
    return (
        <div className={`flex flex-row justify-between gap-2 ${strong ? "font-semibold text-[15px]" : ""}`}>
            <span>{label}</span>
            <span className="text-right whitespace-nowrap">{value}</span>
        </div>
    )
}

const Divider = () => <div className="border-t border-dashed border-black my-2" />

// Cupom no formato de bobina térmica (80 mm). Não é documento fiscal
export default function Receipt({ sale, company }: { sale: Sale, company: Company | null }) {
    return (
        <article className="receipt w-[72mm] mx-auto p-3 bg-white text-black text-[12px] leading-snug font-mono">
            <header className="text-center flex flex-col gap-0.5">
                <strong className="text-[14px]">{company?.name ?? "Vysesystem"}</strong>
                {company?.cnpj && <span>CNPJ {formatCnpj(company.cnpj)}</span>}
                {company?.address && <span>{company.address}</span>}
                {company?.phone && <span>Tel. {company.phone}</span>}
            </header>
            <Divider />
            <div className="text-center font-semibold">CUPOM NÃO FISCAL</div>
            <Line label={`Venda nº ${sale.number ?? "-"}`} value={formatDateTime(sale.createdAt)} />
            {sale.customerName && <div>Cliente: {sale.customerName}</div>}
            {sale.cashierName && <div>Vendedor: {sale.cashierName}</div>}
            <Divider />
            {sale.items.map((item, index) => (
                <div key={item.id ?? index} className="mb-1">
                    <div>{item.productName}</div>
                    <Line label={`${item.quantity} x ${formatCurrency(item.unitPrice)}`} value={formatCurrency(item.total)} />
                    {(item.returnedQuantity ?? 0) > 0 && <div className="pl-2">({item.returnedQuantity} devolvido)</div>}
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
            <Divider />
            <footer className="text-center">Obrigado pela preferência!</footer>
        </article>
    )
}