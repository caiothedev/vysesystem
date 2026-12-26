import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Client } from "@vysesystem/types"
import { getClientCredit, getClients } from "@vysesystem/api-client"
import { formatCurrency, localDate } from "@/format"
import { clientsQueryKey } from "@/queries"

interface CreditFieldsProps {
    client: Client | null
    // Parte da venda que vai para o fiado
    amount: number
    dueDate: string
    fieldClass: string
    onChangeClient: (client: Client | null) => void
    onChangeDueDate: (dueDate: string) => void
}

// Cliente e vencimento da venda fiada, com o que ele já deve. O limite é conferido de novo pela API
export default function CreditFields({ client, amount, dueDate, fieldClass, onChangeClient, onChangeDueDate }: CreditFieldsProps) {
    const [search, setSearch] = useState("")
    const [term, setTerm] = useState("")
    useEffect(() => {
        const timer = setTimeout(() => setTerm(search.trim()), 250)
        return () => clearTimeout(timer)
    }, [search])

    const { data: page, error } = useQuery({
        queryKey: [...clientsQueryKey, term],
        queryFn: () => getClients({ q: term, pageSize: 5 }),
        enabled: !client && term.length > 0,
        retry: false,
    })
    const today = localDate()
    const { data: credit } = useQuery({
        queryKey: [...clientsQueryKey, "credit", client?.id, today],
        queryFn: () => getClientCredit(client!.id, today),
        enabled: client !== null,
        staleTime: 0,
        retry: false,
    })

    return (
        <div className="flex flex-col gap-2 rounded-[15px] border-2 border-foreground p-3">
            {client ? (
                <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{client.name}</span>
                    <button type="button" onClick={() => onChangeClient(null)} className="cursor-pointer text-sm text-text-head hover:brightness-75">Trocar</button>
                </div>
            ) : (
                <>
                    <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        aria-label="Cliente do fiado"
                        placeholder="Cliente do fiado (nome ou telefone)"
                        autoFocus
                        className={fieldClass}
                    />
                    {error && <span role="alert" className="text-[13px] text-red-400">{error.message}</span>}
                    {term && page && (page.items.length === 0
                        ? <span className="text-[13px] text-sub-text">Nenhum cliente encontrado</span>
                        : (
                            <ul>
                                {page.items.map(item => (
                                    <li key={item.id}>
                                        <button type="button" onClick={() => { onChangeClient(item); setSearch("") }} className="w-full cursor-pointer truncate rounded-[15px] px-3 py-1 text-left hover:bg-foreground">
                                            {item.name} <span className="text-sm text-sub-text">{item.phone || item.email}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ))}
                </>
            )}
            {client && (
                <>
                    <label className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-sub-text">Vencimento</span>
                        <input type="date" min={today} value={dueDate} onChange={e => onChangeDueDate(e.target.value)} className={`${fieldClass} w-auto`} />
                    </label>
                    {credit && (
                        <span className="text-[13px] text-sub-text">
                            {credit.openAmount > 0 ? `Já deve ${formatCurrency(credit.openAmount)}` : "Nada em aberto"}
                            {credit.overdueAmount > 0 && <span className="text-red-400"> ({formatCurrency(credit.overdueAmount)} vencidos)</span>}
                            {credit.available !== undefined && ` · disponível ${formatCurrency(credit.available)}`}
                        </span>
                    )}
                    {credit?.available !== undefined && amount > credit.available && (
                        <span role="alert" className="text-[13px] text-red-400">Limite de fiado insuficiente para esta venda</span>
                    )}
                </>
            )}
        </div>
    )
}
