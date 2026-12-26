"use client"

import type { Client } from "@vysesystem/types"
import { formatCurrency } from "@/_lib/format"
import { useClientCredit } from "@/_hooks/use-finance"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

interface CreditInfoProps {
    customer: Client | null
    // Parte da venda que vai para o fiado
    amount: number
    dueDate: string
    minDate: string
    onChangeDueDate: (dueDate: string) => void
}

// Vencimento do fiado e quanto o cliente já deve. A API confere o limite de novo ao fechar a venda
export default function CreditInfo({ customer, amount, dueDate, minDate, onChangeDueDate }: CreditInfoProps) {
    const { data: credit } = useClientCredit(customer?.id)

    if (!customer) {
        return <span role="alert" className="text-[13px] text-red-400">Escolha o cliente para vender fiado</span>
    }

    const overLimit = credit?.available !== undefined && amount > credit.available
    return (
        <div className="flex flex-col gap-2">
            <FormField label="Vencimento do fiado">
                <input type="date" min={minDate} value={dueDate} onChange={(e) => onChangeDueDate(e.target.value)} className={fieldClass} />
            </FormField>
            {credit && (
                <span className="text-[13px] text-[var(--sub-text)]">
                    {credit.openAmount > 0 ? `Já deve ${formatCurrency(credit.openAmount)}` : "Nada em aberto"}
                    {credit.overdueAmount > 0 && <span className="text-red-400"> ({formatCurrency(credit.overdueAmount)} vencidos)</span>}
                    {credit.available !== undefined && ` · disponível ${formatCurrency(credit.available)}`}
                </span>
            )}
            {overLimit && <span role="alert" className="text-[13px] text-red-400">Limite de fiado insuficiente para esta venda</span>}
        </div>
    )
}
