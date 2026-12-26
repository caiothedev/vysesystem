"use client"

import { useEffect } from "react"
import { cn } from "@/_lib/utils"

interface ModalProps {
    open: boolean
    title: string
    onClose: () => void
    // Enquanto true, clicar fora ou apertar Esc não fecha (ex.: requisição em andamento)
    locked?: boolean
    className?: string
    children: React.ReactNode
}

// Moldura padrão dos modais do painel: overlay, painel com título e fechamento por Esc/clique fora
export default function Modal({ open, title, onClose, locked = false, className, children }: ModalProps) {
    useEffect(() => {
        if (!open || locked) return
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") onClose()
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [open, locked, onClose])

    return (
        <div
            // Fechado, o modal continua montado: inerte, seus campos não recebem foco (nem pelo autoFocus) nem Tab
            inert={!open}
            className={`fixed modal-overlay flex items-center justify-center p-3 transition-fast ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
            onClick={locked ? undefined : onClose}
            aria-hidden={!open}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={cn(
                    "bg-[var(--background)] p-6 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto flex flex-col gap-3 transition-fast",
                    open ? "scale-100" : "scale-95",
                    className,
                )}
                onClick={(e) => e.stopPropagation()}
            >
                <h2 className="text-2xl font-semibold pb-1">{title}</h2>
                {children}
            </div>
        </div>
    )
}

export const modalPrimaryButton = "bg-[var(--foreground)] hover:bg-[var(--middleground)] text-[var(--text)] px-4 py-2 rounded-[15px] transition-fast enabled:cursor-pointer disabled:text-[var(--sub-text)]"
export const modalSecondaryButton = "bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer"