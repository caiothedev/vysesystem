"use client"

import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import type { Sale, SaleStatus } from "@vysesystem/types"
import { paymentMethodLabel } from "@/_lib/constants"
import { formatCurrency, formatDateOnly, formatDateTime } from "@/_lib/format"
import { formatQuantity } from "@/_lib/schemas"
import { useCan } from "@/_hooks/use-permission"
import { useUpdateSaleStatus } from "@/_hooks/use-sales"
import Modal from "@/_components/Modals/Modal"
import InvoicePanel from "@/_components/OrdersUi/InvoicePanel"

export const saleStatusLabels: Record<SaleStatus, string> = {
    PENDING: "Pendente",
    COMPLETED: "Concluído",
    CANCELLED: "Cancelado",
}

export const saleStatusColors: Record<SaleStatus, string> = {
    PENDING: "text-yellow-500",
    COMPLETED: "text-green-500",
    CANCELLED: "text-red-500",
}

interface ModalSaleDetailsProps {
    sale: Sale | null
    onClose: () => void
    onReturn: (sale: Sale) => void
    onChanged: (sale: Sale) => void
}

function Row({ label, value, className }: { label: string, value: React.ReactNode, className?: string }) {
    return (
        <div className={`flex flex-row justify-between gap-4 ${className ?? ""}`}>
            <span className="text-[var(--sub-text)]">{label}</span>
            <span className="text-right">{value}</span>
        </div>
    )
}

// Itens, pagamentos e devoluções da venda, com as ações que o papel do usuário permite
export default function ModalSaleDetails({ sale, onClose, onReturn, onChanged }: ModalSaleDetailsProps) {
    const canComplete = useCan("sales.complete")
    const canCancel = useCan("sales.cancel")
    const canReturn = useCan("sales.return")
    const updateStatus = useUpdateSaleStatus()
    const [confirmCancel, setConfirmCancel] = useState(false)

    useEffect(() => setConfirmCancel(false), [sale?.id])

    async function changeStatus(status: SaleStatus) {
        if (!sale) return
        try {
            const updated = await updateStatus.mutateAsync({ id: sale.id, status })
            toast.success(status === "COMPLETED" ? "Venda concluída" : "Venda cancelada")
            onChanged(updated)
        } catch {
            // O erro já foi exibido
        }
    }

    const returnedAll = sale?.items.every(item => (item.returnedQuantity ?? 0) >= item.quantity) ?? true
    const hasActiveInvoice = sale?.invoice?.status === "AUTHORIZED" || sale?.invoice?.status === "PROCESSING"
    const showCancel = sale && canCancel && sale.status !== "CANCELLED" && sale.refundedTotal === 0 && !hasActiveInvoice

    return (
        <Modal open={sale !== null} title={sale ? `Venda #${sale.number ?? "-"}` : "Venda"} onClose={onClose} locked={updateStatus.isPending} className="max-w-xl">
            {sale && (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                        <Row label="Data" value={formatDateTime(sale.createdAt)} />
                        <Row label="Status" value={<span className={saleStatusColors[sale.status]}>{saleStatusLabels[sale.status]}</span>} />
                        <Row label="Cliente" value={sale.customerName || "Cliente avulso"} />
                        <Row label="Vendedor" value={sale.cashierName || "-"} />
                        {sale.creditDueDate && <Row label="Vencimento do fiado" value={formatDateOnly(sale.creditDueDate)} />}
                        {sale.offline && <Row label="Origem" value="Feita sem conexão no caixa" />}
                    </div>
                    <div className="relative w-full overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr>
                                    <th className="p-2 text-left">Item</th>
                                    <th className="p-2 text-right">Qtd</th>
                                    <th className="p-2 text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sale.items.map((item, index) => (
                                    <tr key={item.id ?? index}>
                                        <td className="p-2 border-t-2 border-[var(--foreground)]">
                                            <span className="block">{item.productName}</span>
                                            <span className="text-[13px] text-[var(--sub-text)]">{formatCurrency(item.unitPrice)} / {(item.unit ?? "UN").toLowerCase()}</span>
                                        </td>
                                        <td className="p-2 border-t-2 border-[var(--foreground)] text-right whitespace-nowrap">
                                            {formatQuantity(item.quantity)}
                                            {(item.returnedQuantity ?? 0) > 0 && (
                                                <span className="block text-[13px] text-[var(--sub-text)]">{formatQuantity(item.returnedQuantity ?? 0)} devolvido(s)</span>
                                            )}
                                        </td>
                                        <td className="p-2 border-t-2 border-[var(--foreground)] text-right whitespace-nowrap">{formatCurrency(item.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-col gap-1 bg-[var(--foreground)] p-4 rounded-[15px]">
                        <Row label="Subtotal" value={formatCurrency(sale.subtotal)} />
                        <Row label="Desconto" value={`- ${formatCurrency(sale.discount ?? 0)}`} />
                        <Row label="Total" value={<span className="text-[var(--text-head)]">{formatCurrency(sale.total)}</span>} className="text-xl font-semibold pt-1" />
                        {sale.status !== "PENDING" && sale.payments.map(payment => (
                            <Row key={payment.method} label={paymentMethodLabel(payment.method)} value={formatCurrency(payment.amount)} className="text-[14px]" />
                        ))}
                        {sale.status === "PENDING" && <Row label="Pagamento previsto" value={paymentMethodLabel(sale.paymentMethod)} className="text-[14px]" />}
                        {sale.change > 0 && <Row label="Troco" value={formatCurrency(sale.change)} className="text-[14px]" />}
                        {sale.refundedTotal > 0 && <Row label="Reembolsado" value={`- ${formatCurrency(sale.refundedTotal)}`} className="text-[14px]" />}
                    </div>
                    {sale.returns.length > 0 && (
                        <div className="flex flex-col gap-2 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                            <h3 className="text-[18px] font-medium">Devoluções</h3>
                            {sale.returns.map(saleReturn => (
                                <div key={saleReturn.id} className="flex flex-col gap-1 text-[14px] border-t-2 border-[var(--foreground)] pt-2 first-of-type:border-t-0 first-of-type:pt-0">
                                    <Row label={`${formatDateTime(saleReturn.createdAt)} · ${saleReturn.userName}`} value={`${formatCurrency(saleReturn.amount)} em ${paymentMethodLabel(saleReturn.refundMethod)}`} />
                                    <span className="text-[var(--sub-text)]">
                                        {saleReturn.items.map(item => `${formatQuantity(item.quantity)}x ${item.productName}`).join(", ")} · {saleReturn.reason}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                    <InvoicePanel sale={sale} onChange={(invoice) => onChanged({ ...sale, invoice })} />
                    <div className="flex flex-row flex-wrap justify-end gap-3 pt-1">
                        <a href={`/receipt/${sale.id}`} target="_blank" rel="noopener" className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast">
                            Imprimir cupom
                        </a>
                        {showCancel && (
                            <button
                                type="button"
                                disabled={updateStatus.isPending}
                                onClick={() => confirmCancel ? changeStatus("CANCELLED") : setConfirmCancel(true)}
                                className="px-4 py-2 rounded-[15px] text-red-400 hover:bg-[var(--foreground)] transition-fast disabled:text-[var(--sub-text)] enabled:cursor-pointer"
                            >
                                {confirmCancel ? "Confirmar cancelamento" : "Cancelar venda"}
                            </button>
                        )}
                        {sale.status === "COMPLETED" && canReturn && !returnedAll && (
                            <button type="button" onClick={() => onReturn(sale)} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer">
                                Devolver itens
                            </button>
                        )}
                        {sale.status === "PENDING" && canComplete && (
                            <button type="button" disabled={updateStatus.isPending} onClick={() => changeStatus("COMPLETED")} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] enabled:cursor-pointer">
                                {updateStatus.isPending ? "Concluindo" : "Concluir venda"}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    )
}