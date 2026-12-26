"use client"

import { Purchase } from "@vysesystem/types"
import { purchaseStatuses } from "@/_lib/constants"
import { formatQuantity } from "@/_lib/schemas"
import { formatCurrency, formatDateTime } from "@/_lib/format"
import Modal, { modalSecondaryButton } from "@/_components/Modals/Modal"

interface ModalPurchaseDetailsProps {
    purchase: Purchase | null
    canCancel: boolean
    onClose: () => void
    onCancel: (purchase: Purchase) => void
}

function Info({ label, children }: { label: string, children: React.ReactNode }) {
    return (
        <div className="flex flex-col">
            <span className="text-[13px] text-[var(--sub-text)]">{label}</span>
            <span>{children}</span>
        </div>
    )
}

// Detalhes de uma entrada: itens recebidos, nota e quem registrou
export default function ModalPurchaseDetails({ purchase, canCancel, onClose, onCancel }: ModalPurchaseDetailsProps) {
    const status = purchase ? purchaseStatuses[purchase.status] : null

    return (
        <Modal open={purchase !== null} title={purchase ? `Entrada #${purchase.number}` : "Entrada"} onClose={onClose} className="max-w-2xl">
            {purchase && status && (
                <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        <Info label="Fornecedor">{purchase.supplierName}</Info>
                        <Info label="Data">{formatDateTime(purchase.createdAt)}</Info>
                        <Info label="Status"><span className={status.className}>{status.label}</span></Info>
                        <Info label="Nota fiscal">{purchase.invoiceNumber || "-"}</Info>
                        <Info label="Registrada por">{purchase.userName || "-"}</Info>
                    </div>
                    {purchase.invoiceKey && <Info label="Chave da NF-e"><span className="break-all">{purchase.invoiceKey}</span></Info>}
                    {purchase.notes && <Info label="Observações"><span className="whitespace-pre-wrap">{purchase.notes}</span></Info>}
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-[14px] text-[var(--sub-text)]">
                                    <th className="p-2 font-normal">Produto</th>
                                    <th className="p-2 font-normal text-right">Qtd.</th>
                                    <th className="p-2 font-normal text-right">Custo un.</th>
                                    <th className="p-2 font-normal text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {purchase.items.map((item, index) => (
                                    <tr key={item.productId ?? index} className="border-t-2 border-[var(--foreground)]">
                                        <td className="p-2">{item.productName}</td>
                                        <td className="p-2 text-right">{formatQuantity(item.quantity)}</td>
                                        <td className="p-2 text-right whitespace-nowrap">{formatCurrency(item.unitCost)}</td>
                                        <td className="p-2 text-right whitespace-nowrap">{formatCurrency(item.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-row items-center justify-between bg-[var(--foreground)] p-4 rounded-[15px]">
                        <span className="text-[var(--sub-text)]">Total</span>
                        <span className="text-2xl font-semibold text-[var(--text-head)]">{formatCurrency(purchase.total)}</span>
                    </div>
                    <div className="flex flex-row justify-between gap-2">
                        {canCancel && purchase.status === "RECEIVED" ? (
                            <button
                                type="button"
                                onClick={() => onCancel(purchase)}
                                className="px-4 py-2 rounded-[15px] text-red-400 hover:bg-red-500/10 transition-fast cursor-pointer"
                            >
                                Cancelar entrada
                            </button>
                        ) : <span />}
                        <button type="button" onClick={onClose} className={modalSecondaryButton}>Fechar</button>
                    </div>
                </>
            )}
        </Modal>
    )
}