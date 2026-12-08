"use client"

import { use, useEffect, useRef } from "react"
import Link from "next/link"
import { useActiveCompany } from "@/_contexts/AuthContext"
import { useSale } from "@/_hooks/use-sales"
import Receipt from "@/_components/ReceiptUi/Receipt"

// Página de impressão do cupom: abre a janela de impressão do navegador assim que a venda carrega
export default function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    const company = useActiveCompany()
    const { data: sale, isLoading, error } = useSale(id)
    const printed = useRef(false)

    useEffect(() => {
        if (!sale || printed.current) return
        printed.current = true
        // Espera a fonte e o layout assentarem antes de abrir o diálogo
        const timer = setTimeout(() => window.print(), 300)
        return () => clearTimeout(timer)
    }, [sale])

    return (
        <div className="receipt-page min-h-screen flex flex-col items-center gap-6 p-6">
            <title>{sale ? `Cupom da venda #${sale.number} - Vysesystem` : "Cupom - Vysesystem"}</title>
            <div className="print:hidden flex flex-row gap-3">
                <Link href="/dashboard/orders" className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast">
                    Voltar aos pedidos
                </Link>
                <button type="button" disabled={!sale} onClick={() => window.print()} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer">
                    Imprimir
                </button>
            </div>
            {isLoading && <div className="size-10 border-4 border-[var(--middleground)] border-t-[var(--text-head)] rounded-full animate-spin" />}
            {error && <span role="alert" className="text-red-500">Não foi possível carregar a venda: {error.message}</span>}
            {sale && <Receipt sale={sale} company={company} />}
        </div>
    )
}