"use client"

type DeleteClientProps = {
    onClick: () => void
    disabled: boolean
}

export default function DeleteClient({ onClick, disabled }: DeleteClientProps) {
    return (
        <button onClick={onClick} disabled={disabled} className="whitespace-nowrap px-[15px] py-[5px] bg-[var(--foreground)] enabled:hover:text-red-400 hover:bg-[var(--middleground)] rounded-[15px] disabled:text-[var(--sub-text)] transition-normal disabled:cursor-default enabled:cursor-pointer">
            Excluir Clientes
        </button>
    )
}