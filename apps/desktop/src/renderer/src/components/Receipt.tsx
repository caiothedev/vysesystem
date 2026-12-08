import { createPortal } from "react-dom"
import type { Company, Sale } from "@vysesystem/types"
import { formatCurrency, formatDateTime, paymentMethodLabel } from "@/format"

function Line({ label, value, strong }: { label: string, value: string, strong?: boolean }) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: strong ? 600 : 400 }}>
            <span>{label}</span>
            <span>{value}</span>
        </div>
    )
}

const Divider = () => <div style={{ borderTop: "1px dashed black", margin: "6px 0" }} />

// Cupom não fiscal em bobina de 80 mm. Fica fora do #root e só aparece na impressão (veja styles.css)
export default function Receipt({ sale, company }: { sale: Sale, company?: Company }) {
    return createPortal(
        <article className="print-only" style={{ width: "72mm", padding: "3mm", color: "black", background: "white", fontFamily: "monospace", fontSize: 12 }}>
            <header style={{ textAlign: "center" }}>
                <strong style={{ fontSize: 14 }}>{company?.name ?? "Vysesystem"}</strong>
                {company?.cnpj && <div>CNPJ {company.cnpj}</div>}
                {company?.address && <div>{company.address}</div>}
            </header>
            <Divider />
            <div style={{ textAlign: "center", fontWeight: 600 }}>CUPOM NÃO FISCAL</div>
            <Line label={`Venda nº ${sale.number ?? "-"}`} value={formatDateTime(sale.createdAt)} />
            <Divider />
            {sale.items.map((item, index) => (
                <div key={item.id ?? index} style={{ marginBottom: 4 }}>
                    <div>{item.productName}</div>
                    <Line label={`${item.quantity} x ${formatCurrency(item.unitPrice)}`} value={formatCurrency(item.total)} />
                </div>
            ))}
            <Divider />
            <Line label="Subtotal" value={formatCurrency(sale.subtotal)} />
            {(sale.discount ?? 0) > 0 && <Line label="Desconto" value={`- ${formatCurrency(sale.discount ?? 0)}`} />}
            <Line label="TOTAL" value={formatCurrency(sale.total)} strong />
            <Divider />
            {sale.payments.map(payment => (
                <Line key={payment.method} label={paymentMethodLabel(payment.method)} value={formatCurrency(payment.amount + (payment.method === "MONEY" ? sale.change : 0))} />
            ))}
            {sale.change > 0 && <Line label="Troco" value={formatCurrency(sale.change)} />}
            <Divider />
            <footer style={{ textAlign: "center" }}>Obrigado pela preferência!</footer>
        </article>,
        document.body,
    )
}