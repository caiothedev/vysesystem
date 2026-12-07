"use client"

import { useEffect, useState } from "react"
import { openCashRegisterSchema } from "@/_lib/schemas"
import { toNumber } from "@/_hooks/use-entity-form"
import { useOpenCashRegister } from "@/_hooks/use-cash"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"
import MoneyInput from "@/_components/CashUi/MoneyInput"

interface Props {
    open: boolean
    onClose: () => void
}

// Abertura do caixa: o troco que já está na gaveta
export default function ModalOpenCash({ open, onClose }: Props) {
    const openRegister = useOpenCashRegister()
    const [amount, setAmount] = useState("")
    const [notes, setNotes] = useState("")
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!open) return
        setAmount("")
        setNotes("")
        setError(null)
    }, [open])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (openRegister.isPending) return

        const parsed = openCashRegisterSchema.safeParse({ openingAmount: toNumber(amount) ?? 0, notes })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Valor inválido")

        try {
            await openRegister.mutateAsync(parsed.data)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário
        }
    }

    return (
        <Modal open={open} title="Abrir Caixa" onClose={onClose} locked={openRegister.isPending}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <p className="text-[var(--sub-text)]">Informe o dinheiro que já está na gaveta para o troco.</p>
                <FormField label="Valor de abertura (R$)" error={error ?? undefined}>
                    <MoneyInput value={amount} onChange={(value) => { setAmount(value); setError(null) }} autoFocus />
                </FormField>
                <FormField label="Observação (opcional)">
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={fieldClass} />
                </FormField>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={openRegister.isPending} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={openRegister.isPending} className={modalPrimaryButton}>
                        {openRegister.isPending ? "Abrindo" : "Abrir caixa"}
                    </button>
                </div>
            </form>
        </Modal>
    )
}