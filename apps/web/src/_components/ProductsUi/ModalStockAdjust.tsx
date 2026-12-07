"use client"

import { useEffect, useState } from "react"
import clsx from "clsx"
import { Product } from "@vysesystem/types"
import { stockAdjustmentSchema } from "@/_lib/schemas"
import { stockAdjustmentReasons } from "@/_lib/constants"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    product: Product | null
    isSaving: boolean
    onClose: () => void
    onSave: (input: { quantity: number, reason: string }) => Promise<void>
}

type Direction = "in" | "out"

// Entrada ou saída manual de estoque com motivo (inventário, avaria, perda...)
export default function ModalStockAdjust({ product, isSaving, onClose, onSave }: Props) {
    const [direction, setDirection] = useState<Direction>("in")
    const [quantity, setQuantity] = useState("")
    const [reason, setReason] = useState("")
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!product) return
        setDirection("in")
        setQuantity("")
        setReason("")
        setError(null)
    }, [product])

    const amount = Number(quantity)
    const validAmount = Number.isInteger(amount) && amount > 0
    const current = product?.quantityInStock ?? 0
    const after = validAmount ? current + (direction === "in" ? amount : -amount) : null

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSaving || !product) return

        const parsed = stockAdjustmentSchema.safeParse({ quantity: validAmount ? (direction === "in" ? amount : -amount) : NaN, reason })
        if (!validAmount) return setError("Informe uma quantidade inteira maior que zero")
        if (after !== null && after < 0) return setError(`Só há ${current} un em estoque`)
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Dados inválidos")

        try {
            await onSave(parsed.data)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário
        }
    }

    return (
        <Modal open={product !== null} title="Ajustar Estoque" onClose={onClose} locked={isSaving}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <p className="text-[var(--sub-text)]">
                    {product ? <><span className="text-[var(--text)]">{product.code} · {product.name}</span> tem {current} un em estoque.</> : null}
                </p>
                <div role="radiogroup" aria-label="Tipo de ajuste" className="grid grid-cols-2 gap-2">
                    {([["in", "Entrada (+)"], ["out", "Saída (-)"]] as const).map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={direction === value}
                            onClick={() => { setDirection(value); setError(null) }}
                            className={clsx(
                                "px-3 py-2 border-2 rounded-[15px] transition-normal cursor-pointer",
                                direction === value ? "bg-[var(--middleground)] border-[var(--middleground)]" : "border-[var(--foreground)] hover:border-[var(--middleground)]",
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <FormField label="Quantidade">
                    <input
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        autoFocus
                        value={quantity}
                        onChange={(e) => { setQuantity(e.target.value); setError(null) }}
                        className={fieldClass}
                    />
                </FormField>
                <FormField label="Motivo">
                    <input value={reason} onChange={(e) => { setReason(e.target.value); setError(null) }} maxLength={200} placeholder="Ex.: Inventário" className={fieldClass} />
                </FormField>
                <div className="flex flex-row flex-wrap gap-2">
                    {stockAdjustmentReasons.map(option => (
                        <button
                            key={option}
                            type="button"
                            onClick={() => { setReason(option); setError(null) }}
                            className="px-3 py-1 text-[14px] bg-[var(--foreground)] hover:bg-[var(--middleground)] rounded-full transition-fast cursor-pointer"
                        >
                            {option}
                        </button>
                    ))}
                </div>
                <span className="text-[14px] text-[var(--sub-text)]">
                    Estoque depois do ajuste: <span className={after !== null && after < 0 ? "text-red-400" : "text-[var(--text)]"}>{after === null ? "-" : `${after} un`}</span>
                </span>
                {error && <span role="alert" className="text-[13px] text-red-400">{error}</span>}
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={isSaving} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={isSaving} className={modalPrimaryButton}>{isSaving ? "Salvando" : "Ajustar"}</button>
                </div>
            </form>
        </Modal>
    )
}