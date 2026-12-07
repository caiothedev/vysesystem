"use client"

import { fieldClass } from "@/_components/Modals/FormField"

interface MoneyInputProps {
    value: string
    onChange: (value: string) => void
    autoFocus?: boolean
    id?: string
}

// Campo de valor em reais (texto livre; a tela converte com toNumber, que aceita vírgula)
export default function MoneyInput({ value, onChange, autoFocus, id }: MoneyInputProps) {
    return (
        <input
            id={id}
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={fieldClass}
        />
    )
}