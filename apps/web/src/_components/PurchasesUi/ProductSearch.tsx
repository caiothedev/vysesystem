"use client"

import { useState } from "react"
import toast from "react-hot-toast"
import { Product } from "@vysesystem/types"
import { getProducts } from "@vysesystem/api-client"
import { cn } from "@/_lib/utils"
import { formatQuantity, matchesProductCode } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"
import { useProducts } from "@/_hooks/use-products"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { fieldClass } from "@/_components/Modals/FormField"

const MAX_RESULTS = 8

interface ProductSearchProps {
    inputRef?: React.RefObject<HTMLInputElement | null>
    onSelect: (product: Product) => void
}

// Busca de produto por código ou nome que devolve o produto escolhido e limpa o campo
// (leitor de código de barras: Enter consulta o código na hora)
export default function ProductSearch({ inputRef, onSelect }: ProductSearchProps) {
    const [query, setQuery] = useState("")
    const [isOpen, setIsOpen] = useState(false)
    const [highlighted, setHighlighted] = useState(0)

    const search = useDebouncedValue(query.trim(), 200)
    const { data, isFetching, isPlaceholderData } = useProducts({ q: search, pageSize: MAX_RESULTS }, { enabled: Boolean(search) })
    const isStale = !search || search !== query.trim() || isPlaceholderData
    const matches = isStale ? [] : data?.items ?? []

    function choose(product: Product) {
        onSelect(product)
        setQuery("")
        setIsOpen(false)
    }

    async function searchNow(term: string) {
        try {
            const { items } = await getProducts({ q: term, pageSize: MAX_RESULTS })
            const product = items.find(p => matchesProductCode(p, term)) ?? (items.length === 1 ? items[0] : undefined)
            if (product) choose(product)
            else if (items.length > 0) setIsOpen(true)
            else toast.error("Produto não encontrado")
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível buscar o produto")
        }
    }

    return (
        <div className="relative">
            <input
                ref={inputRef}
                value={query}
                autoComplete="off"
                role="combobox"
                aria-label="Buscar produto"
                aria-expanded={isOpen && matches.length > 0}
                aria-controls="purchase-product-list"
                placeholder="Código, código de barras ou nome do produto"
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
                        else if (query.trim()) void searchNow(query.trim())
                    } else if (e.key === "Escape") {
                        setIsOpen(false)
                    }
                }}
                className={fieldClass}
            />
            {isOpen && search && !isStale && !isFetching && matches.length === 0 && (
                <div className="absolute top-full mt-2 w-full px-3 py-2 border-2 border-[var(--foreground)] rounded-[15px] bg-[var(--background)] z-10 text-[var(--sub-text)]">
                    Nenhum produto encontrado
                </div>
            )}
            {isOpen && matches.length > 0 && (
                <ul id="purchase-product-list" role="listbox" className="absolute top-full mt-2 w-full max-h-72 overflow-auto border-2 border-[var(--foreground)] rounded-[15px] bg-[var(--background)] z-10 shadow-lg">
                    {matches.map((product, index) => (
                        <li
                            key={product.id}
                            role="option"
                            aria-selected={index === highlighted}
                            onMouseDown={(e) => {
                                e.preventDefault()
                                choose(product)
                            }}
                            onMouseEnter={() => setHighlighted(index)}
                            className={cn("flex flex-row items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-fast", index === highlighted && "bg-[var(--foreground)]")}
                        >
                            <span className="truncate">
                                <span className="text-[var(--sub-text)] mr-2">{product.code}</span>
                                {product.name}
                            </span>
                            <span className="flex flex-col items-end shrink-0 text-[14px] text-[var(--sub-text)]">
                                Custo {formatCurrency(product.unitCost)}
                                <span>{formatQuantity(product.quantityInStock, product.unit)} em estoque</span>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}