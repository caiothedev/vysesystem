"use client"

import { useEffect, useState } from "react"
import type { AuditAction, AuditLogEntry, Paginated } from "@vysesystem/types"
import { getAuditLogs } from "@vysesystem/api-client"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"

const actions: { value: AuditAction | "", label: string }[] = [
    { value: "", label: "Todas as ações" },
    { value: "SALE_CANCELLED", label: "Venda cancelada" },
    { value: "SALE_RETURNED", label: "Venda devolvida" },
    { value: "STOCK_ADJUSTED", label: "Estoque ajustado" },
    { value: "CASH_REGISTER_CLOSED", label: "Caixa fechado" },
    { value: "MEMBER_ADDED", label: "Membro adicionado" },
    { value: "MEMBER_ROLE_CHANGED", label: "Função alterada" },
    { value: "MEMBER_REMOVED", label: "Membro removido" },
    { value: "INVOICE_AUTHORIZED", label: "NFC-e autorizada" },
    { value: "INVOICE_CANCELLED", label: "NFC-e cancelada" },
    { value: "DISCOUNT_LIMIT_CHANGED", label: "Limite de desconto alterado" },
    { value: "PRODUCTS_IMPORTED", label: "Produtos importados" },
    { value: "OFFLINE_SALE_PRICE_CHANGED", label: "Venda offline com preço antigo" },
    { value: "FINANCIAL_ENTRY_CANCELLED", label: "Conta cancelada" },
    { value: "FINANCIAL_PAYMENT_RECORDED", label: "Pagamento registrado" },
    { value: "FINANCIAL_PAYMENT_REVERSED", label: "Pagamento estornado" },
]

export default function AuditPage() {
    const [page, setPage] = useState(1)
    const [action, setAction] = useState<AuditAction | "">("")
    const [q, setQ] = useState("")
    const [data, setData] = useState<Paginated<AuditLogEntry> | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let active = true
        setLoading(true)
        setError(null)
        getAuditLogs({ page, pageSize: 20, action: action || undefined, q: q || undefined })
            .then(result => { if (active) setData(result) })
            .catch(err => { if (active) setError(err instanceof Error ? err.message : "Não foi possível carregar a auditoria") })
            .finally(() => { if (active) setLoading(false) })
        return () => { active = false }
    }, [page, action, q])

    return (
        <div className="flex h-full flex-col gap-[15px] p-[18px]">
            <header>
                <h1 className="text-[34px] font-medium">Auditoria</h1>
                <p className="text-[18px] text-[var(--sub-text)]">Histórico das ações importantes realizadas na empresa.</p>
            </header>

            <div className="flex flex-wrap items-center gap-3">
                <input
                    value={q}
                    onChange={event => { setPage(1); setQ(event.target.value) }}
                    placeholder="Buscar por usuário ou resumo"
                    className="w-full max-w-md rounded-[15px] border-2 border-[var(--foreground)] bg-transparent px-3 py-2 outline-none hover:border-[var(--middleground)] focus:border-[var(--middleground)]"
                />
                <select
                    value={action}
                    onChange={event => { setPage(1); setAction(event.target.value as AuditAction | "") }}
                    className="rounded-[15px] border-2 border-[var(--foreground)] bg-[var(--background)] px-3 py-2 outline-none"
                >
                    {actions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
            </div>

            {error ? <p role="alert" className="text-red-400">{error}</p> : null}
            <div className="min-h-0 flex-1 overflow-auto rounded-[15px] border-2 border-[var(--foreground)]">
                <table className="w-full">
                    <thead>
                        <tr className="text-left text-[var(--sub-text)]">
                            <th className="p-3">Data</th>
                            <th className="p-3">Usuário</th>
                            <th className="p-3">Ação</th>
                            <th className="p-3">Resumo</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={4} className="py-8 text-center text-[var(--sub-text)]">Carregando registros...</td></tr>
                        ) : data?.items.length === 0 ? (
                            <tr><td colSpan={4} className="py-8 text-center text-[var(--sub-text)]">Nenhuma ação encontrada.</td></tr>
                        ) : data?.items.map(log => (
                            <tr key={log.id} className="border-t-2 border-[var(--foreground)]">
                                <td className="whitespace-nowrap p-3 text-sm text-[var(--sub-text)]">
                                    {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(log.createdAt))}
                                </td>
                                <td className="p-3">{log.userName}</td>
                                <td className="p-3 text-sm">{actions.find(option => option.value === log.action)?.label ?? log.action}</td>
                                <td className="p-3">{log.summary}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <PaginationBar
                page={data?.page ?? page}
                totalPages={data?.totalPages ?? 1}
                onPageChange={setPage}
                isFetching={loading}
                summary={data ? `${data.total} registro${data.total === 1 ? "" : "s"}` : undefined}
            />
        </div>
    )
}
