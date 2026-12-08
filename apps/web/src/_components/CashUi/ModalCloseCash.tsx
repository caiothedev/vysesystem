"use client"

import { useEffect, useState } from "react"
import type { CashRegisterDetails } from "@vysesystem/types"
import { closeCashRegisterSchema } from "@/_lib/schemas"
import { paymentMethodLabel, paymentMethods } from "@/_lib/constants"
import { formatCurrency, formatDateTime } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import { useCloseCashRegister } from "@/_hooks/use-cash"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"
import MoneyInput from "@/_components/CashUi/MoneyInput"

interface Props {
    open: boolean
    register: CashRegisterDetails
    onClose: () => void
}

function Row({ label, value, strong = false }: { label: string, value: string, strong?: boolean }) {
    return (
        <div className={`flex flex-row justify-between gap-3 ${strong ? "text-lg font-semibold" : ""}`}>
            <span className={strong ? "" : "text-[var(--sub-text)]"}>{label}</span>
            <span>{value}</span>
        </div>
    )
}

function differenceText(difference: number) {
    if (difference === 0) return "Sem diferença"
    return `${difference > 0 ? "Sobra" : "Falta"} de ${formatCurrency(Math.abs(difference))}`
}

// Fechamento: mostra o resumo, pede o dinheiro contado na gaveta e calcula a diferença.
// Depois de fechar, o modal mostra o resultado gravado até o operador confirmar
export default function ModalCloseCash({ open, register, onClose }: Props) {
    const closeRegister = useCloseCashRegister()
    const [counted, setCounted] = useState("")
    const [notes, setNotes] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [result, setResult] = useState<CashRegisterDetails | null>(null)

    useEffect(() => {
        if (!open) return
        setCounted("")
        setNotes("")
        setError(null)
        setResult(null)
    }, [open])

    const shown = result ?? register
    const { summary } = shown
    const countedValue = toNumber(counted)
    const preview = countedValue !== undefined && !Number.isNaN(countedValue)
        ? Math.round((countedValue - summary.expectedCash) * 100) / 100
        : null
    const otherMethods = paymentMethods.filter(method => method.value !== "MONEY" && summary.salesByPaymentMethod[method.value])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (closeRegister.isPending) return

        const parsed = closeCashRegisterSchema.safeParse({ closingAmount: countedValue ?? NaN, notes })
        if (!parsed.success) return setError(countedValue === undefined ? "Informe o dinheiro contado na gaveta" : parsed.error.issues[0]?.message ?? "Valor inválido")

        try {
            setResult(await closeRegister.mutateAsync({ id: register.id, data: parsed.data }))
        } catch {
            // O erro já foi exibido ao usuário
        }
    }

    return (
        <Modal open={open} title={result ? `Caixa #${result.number} fechado` : `Fechar Caixa #${register.number}`} onClose={onClose} locked={closeRegister.isPending} className="max-w-lg">
            <p className="text-[14px] text-[var(--sub-text)]">
                Aberto por {shown.openedByName} em {formatDateTime(shown.openedAt)}
                {result?.closedAt && ` · fechado em ${formatDateTime(result.closedAt)}`}
            </p>
            <div className="flex flex-col gap-2 bg-[var(--foreground)] p-4 rounded-[15px]">
                <Row label="Abertura" value={formatCurrency(shown.openingAmount)} />
                <Row label={`Vendas em dinheiro`} value={`+ ${formatCurrency(summary.salesByPaymentMethod.MONEY ?? 0)}`} />
                <Row label="Suprimentos" value={`+ ${formatCurrency(summary.deposits)}`} />
                <Row label="Sangrias" value={`- ${formatCurrency(summary.withdrawals)}`} />
                {(summary.refundsByPaymentMethod?.MONEY ?? 0) > 0 && (
                    <Row label="Reembolsos em dinheiro" value={`- ${formatCurrency(summary.refundsByPaymentMethod.MONEY ?? 0)}`} />
                )}
                <Row label="Esperado em dinheiro" value={formatCurrency(summary.expectedCash)} strong />
            </div>
            <div className="flex flex-col gap-1 text-[14px]">
                <span className="text-[var(--sub-text)]">{summary.salesCount} venda(s) · {formatCurrency(summary.salesTotal)} no total</span>
                {otherMethods.map(method => (
                    <Row key={method.value} label={paymentMethodLabel(method.value)} value={formatCurrency(summary.salesByPaymentMethod[method.value] ?? 0)} />
                ))}
                {summary.refundsCount > 0 && (
                    <span className="text-[var(--sub-text)]">{summary.refundsCount} devolução(ões) · {formatCurrency(summary.refundsTotal)} reembolsados</span>
                )}
            </div>
            {result ? (
                <>
                    <div className="flex flex-col gap-2 border-2 border-[var(--foreground)] p-4 rounded-[15px]">
                        <Row label="Contado na gaveta" value={formatCurrency(result.closingAmount ?? 0)} />
                        <div className={`text-xl font-semibold ${result.difference === 0 ? "text-green-500" : (result.difference ?? 0) > 0 ? "text-yellow-500" : "text-red-400"}`}>
                            {differenceText(result.difference ?? 0)}
                        </div>
                    </div>
                    <div className="flex justify-end pt-3">
                        <button type="button" onClick={onClose} className={modalPrimaryButton} autoFocus>Concluir</button>
                    </div>
                </>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                    <FormField label="Dinheiro contado na gaveta (R$)" error={error ?? undefined}>
                        <MoneyInput value={counted} onChange={(value) => { setCounted(value); setError(null) }} autoFocus />
                    </FormField>
                    {preview !== null && (
                        <span className={`text-[14px] ${preview === 0 ? "text-green-500" : preview > 0 ? "text-yellow-500" : "text-red-400"}`}>
                            {differenceText(preview)}
                        </span>
                    )}
                    <FormField label="Observação (opcional)">
                        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={fieldClass} />
                    </FormField>
                    <div className="flex justify-end gap-3 pt-3">
                        <button type="button" onClick={onClose} disabled={closeRegister.isPending} className={modalSecondaryButton}>Cancelar</button>
                        <button type="submit" disabled={closeRegister.isPending} className={modalPrimaryButton}>
                            {closeRegister.isPending ? "Fechando" : "Fechar caixa"}
                        </button>
                    </div>
                </form>
            )}
        </Modal>
    )
}