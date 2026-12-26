import { useEffect, useRef, useState } from "react"
import type { Product } from "@vysesystem/types"
import { allowsFraction, isValidQuantity } from "@vysesystem/schemas"
import { parseNumber } from "@/format"

interface QuantityInputProps {
    product: Product
    quantity: number
    // Recebe o foco ao entrar na venda (produto por peso: a quantidade precisa ser digitada)
    autoFocus: boolean
    // false = recusada (sem estoque)
    onChange: (quantity: number) => boolean
    onDone: () => void
}

const toText = (quantity: number) => String(quantity).replace(".", ",")

// Quantidade do item: vale ao sair do campo ou com Enter; inválida, volta à anterior
export default function QuantityInput({ product, quantity, autoFocus, onChange, onDone }: QuantityInputProps) {
    const ref = useRef<HTMLInputElement>(null)
    const [text, setText] = useState(() => toText(quantity))
    useEffect(() => setText(toText(quantity)), [quantity])
    useEffect(() => {
        if (autoFocus) ref.current?.select()
    }, [autoFocus])

    function commit() {
        const value = parseNumber(text)
        if (value === undefined || !isValidQuantity(value, product.unit) || !onChange(value)) setText(toText(quantity))
    }

    return (
        <input
            ref={ref}
            value={text}
            inputMode={allowsFraction(product.unit) ? "decimal" : "numeric"}
            aria-label={`Quantidade de ${product.name}`}
            onChange={e => setText(e.target.value)}
            onFocus={e => e.target.select()}
            onBlur={commit}
            onKeyDown={e => { if (e.key === "Enter") onDone() }}
            className="w-20 rounded-[15px] border-2 border-foreground bg-transparent px-2 py-1 text-right outline-none focus:border-middleground"
        />
    )
}
