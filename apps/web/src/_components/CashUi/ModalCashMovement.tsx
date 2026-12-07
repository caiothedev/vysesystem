"use client"

import { useEffect, useState } from "react"
import type { CashMovementType, CashRegisterDetails } from "@vysesystem/types"
import { cashMovementSchema } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import { useCashMovement } from "@/_hooks/use-cash"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"
import MoneyInput from "@/_components/CashUi/MoneyInput"

interface Props {
    register: CashRegisterDetails
    // null: fechado
    type: CashMovementType | null
    onClose: () => void
}

const COPY: Record<CashMovementType, { title: string, hint: string, button: string, reason: string }> = {
    WITHDRAWAL: {
        title: "Sangria",
        hint: "Retirada de dinheiro da gaveta (ex.: depósito no banco, pagamento de fornecedor).",
        button: "Registrar sangria",
        reason: "Ex.: Depósito no banco",
    },
    DEPOSIT: {
        title: "Suprimento",
        hint: "Dinheiro colocado na gaveta (ex.: reforço de troco).",
        button: "Registrar suprimento",
        reason: "Ex.: Reforço de troco",
    },
}

export default function ModalCashMovement({ register, type, onClose }: Props) {
    const movement = useCashMovement()
    const [amount, setAmount] = useState("")
    const [reason, setReason] = useState("")
    const [error, setError] = useState<string | null>(null)
    // Mantém o texto durante a animação de fechamento
    const [shown, setShown] = useState<CashMovementType>("WITHDRAWAL")

    useEffect(() => {
        if (!type) return
        setShown(type)
        setAmount("")
        setReason("")
        setError(null)
    }, [type])

    const copy = COPY[shown]
    const available = register.summary.expectedCash

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (movement.isPending || !type) return

        const parsed = cashMovementSchema.safeParse({ type, amount: toNumber(amount) ?? NaN, reason })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Dados inválidos")
        if (type === "WITHDRAWAL" && parsed.data.amount > available) {
            return setError(`Só há ${formatCurrency(available)} em dinheiro no caixa`)
        }

        try {
            await movement.mutateAsync({ id: register.id, data: parsed.data })
            onClose()
        } catch {
            // O erro já foi exibido ao usuário
        }
    }

    return (
        <Modal open={type !== null} title={copy.title} onClose={onClose} locked={movement.isPending}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <p className="text-[var(--sub-text)]">{copy.hint}</p>
                <p className="text-[14px] text-[var(--sub-text)]">Dinheiro esperado na gaveta: <span className="text-[var(--text)]">{formatCurrency(available)}</span></p>
                <FormField label="Valor (R$)">
                    <MoneyInput value={amount} onChange={(value) => { setAmount(value); setError(null) }} autoFocus />
                </FormField>
                <FormField label="Motivo">
                    <input value={reason} onChange={(e) => { setReason(e.target.value); setError(null) }} maxLength={200} placeholder={copy.reason} className={fieldClass} />
                </FormField>
                {error && <span role="alert" className="text-[13px] text-red-400">{error}</span>}
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={movement.isPending} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={movement.isPending} className={modalPrimaryButton}>
                        {movement.isPending ? "Registrando" : copy.button}
                    </button>
                </div>
            </form>
        </Modal>
    )
}