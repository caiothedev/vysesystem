"use client"

import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import type { PaymentMethod, Sale } from "@vysesystem/types"
import { planRefund } from "@vysesystem/schemas"
import { paymentMethods } from "@/_lib/constants"
import { formatCurrency } from "@/_lib/format"
import { useCreateSaleReturn } from "@/_hooks/use-sales"
import Modal from "@/_components/Modals/Modal"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

interface ModalSaleReturnProps {
    sale: Sale | null
    onClose: () => void
    onReturned: (sale: Sale) => void
}

// Escolhe quantos de cada item voltam, como o cliente é reembolsado e por quê. O valor é calculado
// com a mesma regra da API (desconto da venda rateado)
export default function ModalSaleReturn({ sale, onClose, onReturned }: ModalSaleReturnProps) {
    const createReturn = useCreateSaleReturn()
    const [quantities, setQuantities] = useState<Record<string, number>>({})
    const [refundMethod, setRefundMethod] = useState<PaymentMethod>("MONEY")
    const [reason, setReason] = useState("")
    const [submitted, setSubmitted] = useState(false)

    useEffect(() => {
        if (!sale) return
        setQuantities({})
        setReason("")
        setSubmitted(false)
        setRefundMethod(sale.payments.length === 1 ? sale.payments[0].method : sale.paymentMethod)
    }, [sale])

    const items = (sale?.items ?? []).filter(item => item.id)
    const request = Object.entries(quantities).filter(([, quantity]) => quantity > 0).map(([saleItemId, quantity]) => ({ saleItemId, quantity }))
    const plan = sale && request.length > 0
        ? planRefund(sale, items.map(item => ({ id: item.id!, quantity: item.quantity, returnedQuantity: item.returnedQuantity ?? 0, unitPrice: item.unitPrice })), request)
        : null
    const reasonError = submitted && !reason.trim() ? "Informe o motivo" : undefined

    function setQuantity(id: string, available: number, quantity: number) {
        setQuantities(prev => ({ ...prev, [id]: Math.max(0, Math.min(available, quantity)) }))
    }

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        setSubmitted(true)
        if (!sale || !plan?.ok || !reason.trim() || createReturn.isPending) return

        try {
            const updated = await createReturn.mutateAsync({ id: sale.id, data: { items: request, refundMethod, reason } })
            toast.success(`Devolução registrada: ${formatCurrency(plan.amount)} reembolsados`)
            onReturned(updated)
        } catch {
            // O erro já foi exibido; o modal continua aberto para nova tentativa
        }
    }

    return (
        <Modal open={sale !== null} title={`Devolver itens${sale?.number ? ` da venda #${sale.number}` : ""}`} onClose={onClose} locked={createReturn.isPending} className="max-w-xl">
            <form onSubmit={submit} className="flex flex-col gap-3">
                <div className="relative w-full overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr>
                                <th className="p-2 text-left">Item</th>
                                <th className="p-2 text-right">Disponível</th>
                                <th className="p-2 text-right">Devolver</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map(item => {
                                const available = item.quantity - (item.returnedQuantity ?? 0)
                                const value = quantities[item.id!] ?? 0
                                return (
                                    <tr key={item.id}>
                                        <td className="p-2 border-t-2 border-[var(--foreground)]">
                                            <span className="block">{item.productName}</span>
                                            <span className="text-[13px] text-[var(--sub-text)]">{formatCurrency(item.unitPrice)} un</span>
                                        </td>
                                        <td className="p-2 border-t-2 border-[var(--foreground)] text-right whitespace-nowrap">{available}</td>
                                        <td className="p-2 border-t-2 border-[var(--foreground)]">
                                            <div className="flex flex-row items-center justify-end gap-2">
                                                <button type="button" aria-label={`Diminuir devolução de ${item.productName}`} disabled={value === 0} onClick={() => setQuantity(item.id!, available, value - 1)} className="size-7 rounded-full bg-[var(--foreground)] enabled:hover:bg-[var(--middleground)] disabled:text-[var(--sub-text)] enabled:cursor-pointer transition-fast">−</button>
                                                <span className="w-6 text-center" aria-live="polite">{value}</span>
                                                <button type="button" aria-label={`Aumentar devolução de ${item.productName}`} disabled={value >= available} onClick={() => setQuantity(item.id!, available, value + 1)} className="size-7 rounded-full bg-[var(--foreground)] enabled:hover:bg-[var(--middleground)] disabled:text-[var(--sub-text)] enabled:cursor-pointer transition-fast">+</button>
                                            </div>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
                <FormField label="Reembolsar em">
                    <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)} className={fieldClass}>
                        {paymentMethods.map(method => (
                            <option key={method.value} value={method.value} className="bg-[var(--background)]">{method.label}</option>
                        ))}
                    </select>
                </FormField>
                <FormField label="Motivo" error={reasonError}>
                    <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: produto com defeito, troca de tamanho" className={fieldClass} />
                </FormField>
                <div className="flex flex-row justify-between bg-[var(--foreground)] p-4 rounded-[15px]">
                    <span className="text-[var(--sub-text)]">Valor a reembolsar</span>
                    <span className="text-xl font-semibold text-[var(--text-head)]">{plan?.ok ? formatCurrency(plan.amount) : formatCurrency(0)}</span>
                </div>
                {plan && !plan.ok && <span role="alert" className="text-[13px] text-red-400">{plan.error}</span>}
                {refundMethod === "MONEY" && <span className="text-[13px] text-[var(--sub-text)]">Reembolso em dinheiro sai do seu caixa aberto.</span>}
                <div className="flex justify-end gap-3 pt-1">
                    <button type="button" onClick={onClose} className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer">Cancelar</button>
                    <button type="submit" disabled={!plan?.ok || createReturn.isPending} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer">
                        {createReturn.isPending ? "Devolvendo" : "Confirmar devolução"}
                    </button>
                </div>
            </form>
        </Modal>
    )
}