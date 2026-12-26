import { useState } from "react"
import type { PendingSale } from "../../../shared/bridge"
import { formatCurrency, formatDateTime } from "@/format"

// Vendas feitas sem conexão que ainda não chegaram ao servidor, com o motivo das recusadas
export default function PendingSales({ sales }: { sales: PendingSale[] }) {
    const [isOpen, setIsOpen] = useState(false)
    const [isRetrying, setIsRetrying] = useState(false)
    const [stillOffline, setStillOffline] = useState(false)
    const [confirming, setConfirming] = useState<string | null>(null)
    if (sales.length === 0) return null

    const refused = sales.filter(sale => sale.error).length
    const total = sales.reduce((sum, sale) => sum + sale.total, 0)

    async function retry() {
        setIsRetrying(true)
        setStillOffline(false)
        try {
            await window.vyse.offline.retry()
            setStillOffline(!(await window.vyse.offline.getState()).online)
        } finally {
            setIsRetrying(false)
        }
    }

    return (
        <section aria-label="Vendas guardadas" className="mt-3 flex flex-col gap-2 rounded-[15px] border-2 border-foreground px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <span role="status">
                    {sales.length === 1 ? "1 venda guardada" : `${sales.length} vendas guardadas`} neste computador ({formatCurrency(total)})
                    {refused > 0 && <span className="text-red-400"> · {refused} {refused === 1 ? "recusada" : "recusadas"} pelo servidor</span>}
                </span>
                <span className="flex gap-2">
                    <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(prev => !prev)} className="cursor-pointer rounded-[15px] border-2 border-foreground px-[15px] py-[5px] text-sm transition-all duration-150 hover:border-middleground">
                        {isOpen ? "Esconder" : "Ver vendas"}
                    </button>
                    <button type="button" onClick={retry} disabled={isRetrying} className="rounded-[15px] bg-foreground px-[15px] py-[5px] text-sm transition-all duration-150 enabled:cursor-pointer enabled:hover:bg-middleground disabled:text-sub-text">
                        {isRetrying ? "Enviando" : "Enviar agora"}
                    </button>
                </span>
            </div>
            {stillOffline && <span role="alert" className="text-sm text-red-400">Ainda sem conexão. As vendas continuam guardadas e serão enviadas quando ela voltar.</span>}
            {isOpen && (
                <ul className="max-h-48 overflow-y-auto">
                    {sales.map(sale => (
                        <li key={sale.id} className="flex items-center justify-between gap-4 border-t-2 border-foreground py-2">
                            <span className="flex min-w-0 flex-col">
                                <span className="truncate">{formatDateTime(sale.createdAt)} · {sale.description}</span>
                                {sale.error && <span className="text-[13px] text-red-400">{sale.error}</span>}
                                {!sale.error && sale.waitingFor && <span className="text-[13px] text-sub-text">Será enviada quando {sale.waitingFor} entrar neste computador</span>}
                            </span>
                            <span className="flex items-center gap-3 whitespace-nowrap">
                                {formatCurrency(sale.total)}
                                {sale.error && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (confirming !== sale.id) return setConfirming(sale.id)
                                            setConfirming(null)
                                            void window.vyse.offline.discard(sale.id)
                                        }}
                                        className="cursor-pointer text-sm text-red-400 hover:underline"
                                    >
                                        {confirming === sale.id ? "Apagar sem registrar?" : "Descartar"}
                                    </button>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}
