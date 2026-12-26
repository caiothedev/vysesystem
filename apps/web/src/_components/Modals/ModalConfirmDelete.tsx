"use client"

import { useState } from "react"

interface Props {
    open: boolean
    title: string
    description: string
    onClose: () => void
    onConfirm: () => void | Promise<void>
    confirmLabel?: string
    pendingLabel?: string
}

export default function ModalConfirmDelete({ open, title, description, onClose, onConfirm, confirmLabel = "Excluir", pendingLabel = "Excluindo" }: Props) {
    const [isDeleting, setIsDeleting] = useState(false)

    async function confirm() {
        if (isDeleting) return
        setIsDeleting(true)
        try {
            await onConfirm()
        } finally {
            setIsDeleting(false)
        }
    }

    return (
        <div inert={!open} className={`fixed modal-overlay flex items-center justify-center p-3 transition-fast ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} onClick={isDeleting ? undefined : onClose}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-delete-title" className={`bg-[var(--background)] p-6 rounded-2xl space-y-3 w-full max-w-md transition-fast ${open ? "scale-100" : "scale-95"}`} onClick={(e) => e.stopPropagation()}>
                <h2 id="confirm-delete-title" className="text-2xl font-semibold pb-1">{title}</h2>
                <p className="text-[var(--sub-text)]">{description}</p>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={isDeleting} className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer">
                        Cancelar
                    </button>
                    <button type="button" onClick={confirm} disabled={isDeleting} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] text-red-400 px-4 py-2 rounded-[15px] transition-fast cursor-pointer">
                        {isDeleting ? pendingLabel : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}