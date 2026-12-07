"use client"

import { useState } from "react"
import type { CashMovementType, CashRegisterDetails } from "@vysesystem/types"
import { formatCurrency, formatDateTime } from "@/_lib/format"
import { useCurrentCashRegister } from "@/_hooks/use-cash"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import ModalOpenCash from "@/_components/CashUi/ModalOpenCash"
import ModalCashMovement from "@/_components/CashUi/ModalCashMovement"
import ModalCloseCash from "@/_components/CashUi/ModalCloseCash"

// Situação do caixa do operador logado, no topo do PDV: abrir, sangria, suprimento e fechar
export default function CashRegisterBar() {
    const { data: register, isLoading, error } = useCurrentCashRegister()
    const [isOpening, setIsOpening] = useState(false)
    const [movementType, setMovementType] = useState<CashMovementType | null>(null)
    // Guarda o caixa sendo fechado: depois do fechamento o caixa atual vira null,
    // e o modal ainda precisa dele para mostrar o resultado
    const [closing, setClosing] = useState<CashRegisterDetails | null>(null)

    if (isLoading) {
        return <div className="px-4 py-3 border-2 border-[var(--foreground)] rounded-[15px] text-[var(--sub-text)]">Carregando caixa</div>
    }

    if (error) {
        return <div className="px-4 py-3 border-2 border-[var(--foreground)] rounded-[15px] text-red-400">Não foi possível carregar o caixa: {error.message}</div>
    }

    return (
        <>
            <div className="flex flex-row flex-wrap items-center justify-between gap-3 px-4 py-3 border-2 border-[var(--foreground)] rounded-[15px]">
                {register ? (
                    <>
                        <div className="flex flex-row flex-wrap items-center gap-x-5 gap-y-1">
                            <span className="flex flex-row items-center gap-2 font-semibold">
                                <span className="size-3 rounded-full bg-green-500" aria-hidden />
                                Caixa #{register.number} aberto
                            </span>
                            <span className="text-[14px] text-[var(--sub-text)]">desde {formatDateTime(register.openedAt)}</span>
                            <span className="text-[14px] text-[var(--sub-text)]">
                                {register.summary.salesCount} venda(s) · {formatCurrency(register.summary.salesTotal)}
                            </span>
                            <span className="text-[14px] text-[var(--sub-text)]">
                                Na gaveta: <span className="text-[var(--text-head)]">{formatCurrency(register.summary.expectedCash)}</span>
                            </span>
                        </div>
                        <div className="flex flex-row flex-wrap items-center gap-2">
                            <ToolbarButton onClick={() => setMovementType("WITHDRAWAL")}>Sangria</ToolbarButton>
                            <ToolbarButton onClick={() => setMovementType("DEPOSIT")}>Suprimento</ToolbarButton>
                            <ToolbarButton danger onClick={() => setClosing(register)}>Fechar caixa</ToolbarButton>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex flex-col">
                            <span className="flex flex-row items-center gap-2 font-semibold">
                                <span className="size-3 rounded-full bg-red-500" aria-hidden />
                                Caixa fechado
                            </span>
                            <span className="text-[14px] text-[var(--sub-text)]">As vendas registradas agora não entram em nenhum caixa.</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOpening(true)}
                            className="px-[15px] py-[5px] bg-[var(--text-head)] text-[var(--background)] font-semibold rounded-[15px] transition-normal hover:brightness-90 cursor-pointer"
                        >
                            Abrir caixa
                        </button>
                    </>
                )}
            </div>
            <ModalOpenCash open={isOpening} onClose={() => setIsOpening(false)} />
            {register && <ModalCashMovement register={register} type={movementType} onClose={() => setMovementType(null)} />}
            {closing && (
                <ModalCloseCash
                    open
                    // Enquanto aberto, usa os totais mais recentes do mesmo caixa
                    register={register?.id === closing.id ? register : closing}
                    onClose={() => setClosing(null)}
                />
            )}
        </>
    )
}