"use client"

import { useEffect, useState } from "react"
import type { FinancialEntry, PaymentMethod } from "@vysesystem/types"
import { paymentMethodLabel, paymentMethods } from "@/_lib/constants"
import { formatCurrency, formatDateOnly, formatDateTime } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import { usePayFinancialEntry, useReverseFinancialPayment, useUpdateFinancialEntry } from "@/_hooks/use-finance"
import { useCan } from "@/_hooks/use-permission"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"
import { entryStatus } from "./entry-status"

interface Props {
    entry: FinancialEntry | null
    onClose: () => void
    onChanged: (entry: FinancialEntry) => void
}

// Uma conta não se paga com mais fiado
const settleMethods = paymentMethods.filter(method => method.value !== "STORE_CREDIT")

function Row({ label, value }: { label: string, value: React.ReactNode }) {
    return (
        <div className="flex flex-row justify-between gap-4">
            <span className="text-[var(--sub-text)]">{label}</span>
            <span className="text-right">{value}</span>
        </div>
    )
}

// Dados da conta, pagamentos feitos e o formulário para pagar ou receber (total ou parcial)
export default function ModalFinancialEntryDetails({ entry, onClose, onChanged }: Props) {
    const canManage = useCan("finance.manage")
    const pay = usePayFinancialEntry()
    const reverse = useReverseFinancialPayment()
    const update = useUpdateFinancialEntry()

    const [amountText, setAmountText] = useState("")
    const [method, setMethod] = useState<PaymentMethod>("MONEY")
    const [useCashRegister, setUseCashRegister] = useState(true)
    const [dueDate, setDueDate] = useState("")
    const [confirmCancel, setConfirmCancel] = useState(false)

    useEffect(() => {
        if (!entry) return
        setAmountText(entry.remaining > 0 ? entry.remaining.toFixed(2).replace(".", ",") : "")
        setDueDate(entry.dueDate)
        setConfirmCancel(false)
    }, [entry])

    const isReceivable = entry?.type === "RECEIVABLE"
    const isPending = pay.isPending || reverse.isPending || update.isPending
    const amount = toNumber(amountText)
    const amountError = amount === undefined || Number.isNaN(amount) || amount <= 0
        ? "Informe um valor maior que zero"
        : entry && amount > entry.remaining
            ? `O restante é ${formatCurrency(entry.remaining)}`
            : undefined
    // Fiado e compras são cancelados pela venda ou pela entrada
    const canCancel = canManage && entry?.status === "OPEN" && !entry.saleId && !entry.purchaseId && entry.paidAmount === 0

    async function run(action: () => Promise<FinancialEntry>) {
        try {
            onChanged(await action())
        } catch {
            // O erro já foi exibido ao usuário
        }
    }

    function submit(e: React.FormEvent) {
        e.preventDefault()
        if (!entry || amountError || amount === undefined || isPending) return
        void run(() => pay.mutateAsync({ id: entry.id, data: { amount, method, useCashRegister: method === "MONEY" && useCashRegister } }))
    }

    const status = entry && entryStatus(entry)

    return (
        <Modal open={entry !== null} title={entry?.description ?? "Conta"} onClose={onClose} locked={isPending} className="max-w-lg">
            {entry && status && (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                        <Row label="Situação" value={<span className={status.className}>{status.label}</span>} />
                        {entry.partyName && <Row label={isReceivable ? "Cliente" : "Fornecedor"} value={entry.partyName} />}
                        {entry.category && <Row label="Categoria" value={entry.category} />}
                        {entry.installments > 1 && <Row label="Parcela" value={`${entry.installment} de ${entry.installments}`} />}
                        <Row label="Vencimento" value={formatDateOnly(entry.dueDate)} />
                    </div>
                    <div className="flex flex-col gap-1 bg-[var(--foreground)] p-4 rounded-[15px]">
                        <Row label="Valor" value={formatCurrency(entry.amount)} />
                        <Row label={isReceivable ? "Recebido" : "Pago"} value={formatCurrency(entry.paidAmount)} />
                        <Row label="Restante" value={<span className="text-xl font-semibold text-[var(--text-head)]">{formatCurrency(entry.remaining)}</span>} />
                    </div>

                    {entry.payments.length > 0 && (
                        <ul className="flex flex-col gap-2 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                            {entry.payments.map(payment => (
                                <li key={payment.id} className="flex flex-row items-center justify-between gap-3">
                                    <div className="flex flex-col">
                                        <span>{formatCurrency(payment.amount)} · {paymentMethodLabel(payment.method)}</span>
                                        <span className="text-[13px] text-[var(--sub-text)]">
                                            {formatDateTime(payment.paidAt)} por {payment.userName}{payment.fromCashRegister && " · pelo caixa"}
                                        </span>
                                    </div>
                                    {canManage && entry.status !== "CANCELLED" && (
                                        <button
                                            type="button"
                                            disabled={isPending}
                                            onClick={() => void run(() => reverse.mutateAsync({ id: entry.id, paymentId: payment.id }))}
                                            className="text-[14px] text-[var(--sub-text)] enabled:hover:text-red-400 transition-fast enabled:cursor-pointer"
                                        >
                                            Estornar
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}

                    {entry.status === "OPEN" && (
                        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                            <div className="grid grid-cols-2 gap-3">
                                <FormField label={isReceivable ? "Valor recebido (R$)" : "Valor pago (R$)"} error={amountError}>
                                    <input value={amountText} inputMode="decimal" onChange={(e) => setAmountText(e.target.value)} className={fieldClass} />
                                </FormField>
                                <FormField label="Forma">
                                    <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={fieldClass}>
                                        {settleMethods.map(item => <option key={item.value} value={item.value} className="bg-[var(--background)]">{item.label}</option>)}
                                    </select>
                                </FormField>
                            </div>
                            {method === "MONEY" && (
                                <label className="flex flex-row items-center gap-2 cursor-pointer w-fit">
                                    <input type="checkbox" checked={useCashRegister} onChange={(e) => setUseCashRegister(e.target.checked)} className="accent-[var(--text-head)] w-4 h-4" />
                                    <span>{isReceivable ? "Entrou no meu caixa aberto" : "Saiu do meu caixa aberto"}</span>
                                </label>
                            )}
                            {canManage && (
                                <div className="flex flex-row items-end gap-3">
                                    <FormField label="Mudar vencimento" className="flex-1">
                                        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={fieldClass} />
                                    </FormField>
                                    <button
                                        type="button"
                                        disabled={isPending || !dueDate || dueDate === entry.dueDate}
                                        onClick={() => void run(() => update.mutateAsync({ id: entry.id, data: { dueDate } }))}
                                        className={modalPrimaryButton}
                                    >
                                        Alterar
                                    </button>
                                </div>
                            )}
                            <div className="flex flex-row flex-wrap justify-end gap-3 pt-1">
                                {canCancel && (
                                    <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => confirmCancel ? void run(() => update.mutateAsync({ id: entry.id, data: { status: "CANCELLED" } })) : setConfirmCancel(true)}
                                        className={`${modalSecondaryButton} text-red-400`}
                                    >
                                        {confirmCancel ? "Confirmar cancelamento" : "Cancelar conta"}
                                    </button>
                                )}
                                <button type="submit" disabled={isPending || Boolean(amountError)} className={modalPrimaryButton}>
                                    {pay.isPending ? "Registrando" : isReceivable ? "Receber" : "Pagar"}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            )}
        </Modal>
    )
}
