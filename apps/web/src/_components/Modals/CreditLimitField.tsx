"use client"

import { useCan } from "@/_hooks/use-permission"
import { toNumber } from "@/_hooks/use-entity-form"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

// Texto do campo -> valor da API: vazio é "sem limite" (null); texto inválido vira NaN e a API recusa
export function parseCreditLimit(text: string): number | null {
    return toNumber(text) ?? null
}

export function creditLimitError(text: string): string | undefined {
    const limit = parseCreditLimit(text)
    return limit !== null && !(limit >= 0) ? "Limite inválido" : undefined
}

// Limite de fiado do cliente. O operador de caixa não vê o campo: a API também recusa a mudança
export default function CreditLimitField({ value, onChange }: { value: string, onChange: (value: string) => void }) {
    const canManage = useCan("finance.manage")
    if (!canManage) return null

    return (
        <FormField label="Limite de fiado (R$)" error={creditLimitError(value)}>
            <input inputMode="decimal" placeholder="Sem limite" value={value} onChange={(e) => onChange(e.target.value)} className={fieldClass} />
        </FormField>
    )
}
