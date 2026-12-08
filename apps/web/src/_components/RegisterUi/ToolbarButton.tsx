"use client"

import { cn } from "@/_lib/utils"

type ToolbarButtonProps = {
    onClick: () => void
    disabled?: boolean
    // Ação destrutiva: o texto fica vermelho no hover
    danger?: boolean
    children: React.ReactNode
}

// Botão das barras de ação das telas de cadastro (mesmo visual de "Editar Clientes")
export default function ToolbarButton({ onClick, disabled = false, danger = false, children }: ToolbarButtonProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "whitespace-nowrap px-[15px] py-[5px] bg-[var(--foreground)] hover:bg-[var(--middleground)] rounded-[15px] disabled:text-[var(--sub-text)] transition-normal disabled:cursor-default enabled:cursor-pointer",
                danger && "enabled:hover:text-red-400",
            )}
        >
            {children}
        </button>
    )
}