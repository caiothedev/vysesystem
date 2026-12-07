"use client"

import { useState } from "react"
import { Supplier } from "@vysesystem/types"
import { cn } from "@/_lib/utils"
import { formatCnpj } from "@/_lib/format"
import { useSuppliers } from "@/_hooks/use-suppliers"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { fieldClass } from "@/_components/Modals/FormField"

const MAX_RESULTS = 8

interface SupplierPickerProps {
    value: Supplier | null
    onChange: (supplier: Supplier | null) => void
    autoFocus?: boolean
}

// Busca o fornecedor no servidor pelo nome, CNPJ ou e-mail
export default function SupplierPicker({ value, onChange, autoFocus }: SupplierPickerProps) {
    const [query, setQuery] = useState("")
    const [isOpen, setIsOpen] = useState(false)
    const [highlighted, setHighlighted] = useState(0)

    // Sem texto, mostra os primeiros fornecedores em ordem alfabética
    const search = useDebouncedValue(query.trim(), 250)
    const { data, isFetching, isPlaceholderData } = useSuppliers({ q: search, pageSize: MAX_RESULTS }, { enabled: isOpen && !value })
    const isStale = search !== query.trim() || isPlaceholderData
    const matches = isStale ? [] : data?.items ?? []

    function choose(supplier: Supplier) {
        onChange(supplier)
        setQuery("")
        setIsOpen(false)
    }

    if (value) {
        return (
            <div className={cn(fieldClass, "flex flex-row items-center justify-between gap-2")}>
                <span className="truncate">
                    {value.name}
                    {value.cnpj && <span className="text-[var(--sub-text)] ml-2 text-[14px]">{formatCnpj(value.cnpj)}</span>}
                </span>
                <button type="button" onClick={() => onChange(null)} aria-label="Trocar fornecedor" className="text-[var(--sub-text)] hover:text-red-400 transition-fast cursor-pointer">
                    ✕
                </button>
            </div>
        )
    }

    return (
        <div className="relative">
            <input
                value={query}
                autoComplete="off"
                autoFocus={autoFocus}
                role="combobox"
                aria-expanded={isOpen && matches.length > 0}
                aria-controls="purchase-supplier-list"
                placeholder="Buscar fornecedor"
                onChange={(e) => {
                    setQuery(e.target.value)
                    setIsOpen(true)
                    setHighlighted(0)
                }}
                onFocus={() => setIsOpen(true)}
                onBlur={() => setIsOpen(false)}
                onKeyDown={(e) => {
                    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length > 0) {
                        e.preventDefault()
                        setHighlighted(prev => (prev + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length)
                    } else if (e.key === "Enter") {
                        e.preventDefault()
                        if (matches[highlighted]) choose(matches[highlighted])
                    } else if (e.key === "Escape") {
                        setIsOpen(false)
                    }
                }}
                className={fieldClass}
            />
            {isOpen && !isStale && !isFetching && matches.length === 0 && (
                <div className="absolute top-full mt-2 w-full px-3 py-2 border-2 border-[var(--foreground)] rounded-[15px] bg-[var(--background)] z-10 text-[var(--sub-text)]">
                    {search ? "Nenhum fornecedor encontrado" : "Nenhum fornecedor cadastrado"}
                </div>
            )}
            {isOpen && matches.length > 0 && (
                <ul id="purchase-supplier-list" role="listbox" className="absolute top-full mt-2 w-full max-h-72 overflow-auto border-2 border-[var(--foreground)] rounded-[15px] bg-[var(--background)] z-10 shadow-lg">
                    {matches.map((supplier, index) => (
                        <li
                            key={supplier.id}
                            role="option"
                            aria-selected={index === highlighted}
                            onMouseDown={(e) => {
                                e.preventDefault()
                                choose(supplier)
                            }}
                            onMouseEnter={() => setHighlighted(index)}
                            className={cn("flex flex-col px-3 py-2 cursor-pointer transition-fast", index === highlighted && "bg-[var(--foreground)]")}
                        >
                            <span className="truncate">{supplier.name}</span>
                            {supplier.cnpj && <span className="text-[14px] text-[var(--sub-text)]">{formatCnpj(supplier.cnpj)}</span>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}