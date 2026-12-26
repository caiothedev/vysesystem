"use client"

import { useEffect, useState } from "react"
import { Product } from "@vysesystem/types"
import { allowsFraction, formatQuantity, isValidQuantity, lineTotal } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"

export type CartItem = {
    product: Product
    quantity: number
}

interface CartTableProps {
    items: CartItem[]
    onChangeQuantity: (productId: string, quantity: number) => void
    onRemove: (productId: string) => void
}

const stepButtonClass = "size-7 flex items-center justify-center rounded-full bg-[var(--foreground)] hover:bg-[var(--middleground)] disabled:text-[var(--sub-text)] transition-fast enabled:cursor-pointer"

// Quantidade de item por peso ou volume: digitada, e aplicada ao sair do campo ou com Enter
function FractionInput({ item, onChange }: { item: CartItem, onChange: (quantity: number) => void }) {
    const [text, setText] = useState(String(item.quantity))
    useEffect(() => setText(String(item.quantity)), [item.quantity])

    function commit() {
        const quantity = Number(text)
        if (isValidQuantity(quantity, item.product.unit)) onChange(quantity)
        // Valor inválido ou recusado (sem estoque): volta ao que está no pedido
        setText(String(item.quantity))
    }

    return (
        <input
            type="number"
            min={0}
            step="0.001"
            inputMode="decimal"
            aria-label={`Quantidade de ${item.product.name}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur() }}
            className="w-24 px-2 py-1 text-right bg-transparent border-2 border-[var(--foreground)] focus:border-[var(--middleground)] rounded-[15px] outline-none transition-fast"
        />
    )
}

// Itens do pedido em andamento, com ajuste de quantidade e remoção
export default function CartTable({ items, onChangeQuantity, onRemove }: CartTableProps) {
    return (
        <div className="relative w-full overflow-x-auto">
            <table className="w-full">
                <thead>
                    <tr>
                        <th className="p-2 text-left">#</th>
                        <th className="p-2 text-left">Produto</th>
                        <th className="p-2 text-center">Qtd</th>
                        <th className="p-2 text-right whitespace-nowrap">Valor un.</th>
                        <th className="p-2 text-right">Total</th>
                        <th className="p-2"><span className="sr-only">Remover</span></th>
                    </tr>
                </thead>
                <tbody>
                    {items.length === 0 ? (
                        <tr>
                            <td colSpan={6} className="text-center py-8 text-[var(--sub-text)]">
                                Nenhum item no pedido. Busque um produto pelo código, código de barras ou nome para começar.
                            </td>
                        </tr>
                    ) : (
                        items.map((item, index) => (
                            <tr key={item.product.id}>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-[var(--sub-text)]">{index + 1}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)]">
                                    <span className="text-[var(--sub-text)] mr-2">{item.product.code}</span>
                                    {item.product.name}
                                </td>
                                <td className="p-2 border-t-2 border-[var(--foreground)]">
                                    {allowsFraction(item.product.unit) ? (
                                        <div className="flex flex-row items-center justify-center gap-2">
                                            <FractionInput item={item} onChange={(quantity) => onChangeQuantity(item.product.id, quantity)} />
                                            <span className="text-[var(--sub-text)]">{item.product.unit.toLowerCase()}</span>
                                        </div>
                                    ) : <div className="flex flex-row items-center justify-center gap-2">
                                        <button
                                            type="button"
                                            aria-label={`Diminuir quantidade de ${item.product.name}`}
                                            disabled={item.quantity <= 1}
                                            onClick={() => onChangeQuantity(item.product.id, item.quantity - 1)}
                                            className={stepButtonClass}
                                        >
                                            -
                                        </button>
                                        <span className="min-w-6 text-center">{formatQuantity(item.quantity)}</span>
                                        <button
                                            type="button"
                                            aria-label={`Aumentar quantidade de ${item.product.name}`}
                                            onClick={() => onChangeQuantity(item.product.id, item.quantity + 1)}
                                            className={stepButtonClass}
                                        >
                                            +
                                        </button>
                                    </div>}
                                </td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-right whitespace-nowrap">{formatCurrency(item.product.finalPrice)}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-right whitespace-nowrap">{formatCurrency(lineTotal(item.product.finalPrice, item.quantity))}</td>
                                <td className="p-2 border-t-2 border-[var(--foreground)] text-right">
                                    <button
                                        type="button"
                                        title="Remover item"
                                        aria-label={`Remover ${item.product.name}`}
                                        onClick={() => onRemove(item.product.id)}
                                        className="p-1 rounded-full hover:bg-[var(--foreground)] transition-fast cursor-pointer"
                                    >
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-400">
                                            <path d="M3 6h18" />
                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                        </svg>
                                    </button>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    )
}