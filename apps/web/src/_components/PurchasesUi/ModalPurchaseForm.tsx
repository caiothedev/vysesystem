"use client"

import { useEffect, useRef, useState } from "react"
import { Product, Supplier } from "@vysesystem/types"
import { allowsFraction, countUnits, createPurchaseSchema, formatQuantity, isValidQuantity, lineTotal, toQuantity } from "@/_lib/schemas"
import { formatCurrency, localDate } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"
import { fieldClass } from "@/_components/Modals/FormField"
import SupplierPicker from "./SupplierPicker"
import ProductSearch from "./ProductSearch"

const toCents = (value: number) => Math.round(value * 100) / 100

// Linha em edição: quantidade e custo ficam como texto até salvar
type Line = { product: Product, quantityText: string, unitCostText: string }

function parseLine(line: Line) {
    const quantity = toNumber(line.quantityText)
    const unitCost = toNumber(line.unitCostText)
    const quantityError = quantity === undefined || !isValidQuantity(quantity, line.product.unit)
    const costError = unitCost === undefined || Number.isNaN(unitCost) || unitCost < 0
    return {
        quantity: quantityError ? 0 : quantity!,
        unitCost: costError ? 0 : unitCost!,
        quantityError,
        costError,
    }
}

export interface PurchaseFormData {
    supplierId: string
    invoiceNumber?: string
    notes?: string
    updateCost: boolean
    items: { productId: string, quantity: number, unitCost: number }[]
    // Compra a prazo
    payable?: { dueDate: string, installments: number }
}

interface ModalPurchaseFormProps {
    open: boolean
    isSaving: boolean
    onClose: () => void
    onSave: (data: PurchaseFormData) => Promise<void>
}

// Nova entrada de mercadoria: fornecedor, itens com custo pago e nota fiscal
export default function ModalPurchaseForm({ open, isSaving, onClose, onSave }: ModalPurchaseFormProps) {
    const [supplier, setSupplier] = useState<Supplier | null>(null)
    const [lines, setLines] = useState<Line[]>([])
    const [invoiceNumber, setInvoiceNumber] = useState("")
    const [notes, setNotes] = useState("")
    const [updateCost, setUpdateCost] = useState(true)
    const [isCredit, setIsCredit] = useState(false)
    const [dueDate, setDueDate] = useState(() => localDate(30))
    const [installments, setInstallments] = useState("1")
    const [error, setError] = useState<string | null>(null)
    const productRef = useRef<HTMLInputElement>(null)

    // Cada abertura começa um formulário limpo
    useEffect(() => {
        if (!open) return
        setSupplier(null)
        setLines([])
        setInvoiceNumber("")
        setNotes("")
        setUpdateCost(true)
        setIsCredit(false)
        setDueDate(localDate(30))
        setInstallments("1")
        setError(null)
    }, [open])

    function addProduct(product: Product) {
        setError(null)
        setLines(prev => {
            const existing = prev.find(line => line.product.id === product.id)
            if (existing) {
                // Bipar o mesmo produto de novo soma uma unidade
                return prev.map(line => line === existing
                    ? { ...line, quantityText: String(toQuantity((toNumber(line.quantityText) || 0) + 1)) }
                    : line)
            }
            return [...prev, { product, quantityText: "1", unitCostText: product.unitCost.toFixed(2) }]
        })
    }

    function updateLine(productId: string, patch: Partial<Line>) {
        setLines(prev => prev.map(line => line.product.id === productId ? { ...line, ...patch } : line))
    }

    const parsed = lines.map(line => ({ line, ...parseLine(line) }))
    const total = toCents(parsed.reduce((sum, item) => sum + lineTotal(item.unitCost, item.quantity), 0))
    const units = countUnits(parsed.map(item => ({ quantity: item.quantity, unit: item.line.product.unit })))
    const hasLineError = parsed.some(item => item.quantityError || item.costError)

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSaving) return

        const result = createPurchaseSchema.safeParse({
            supplierId: supplier?.id ?? "",
            invoiceNumber,
            notes,
            updateCost,
            payable: isCredit ? { dueDate, installments: Number(installments) } : undefined,
            items: parsed.map(item => ({ productId: item.line.product.id, quantity: item.quantity, unitCost: item.unitCost })),
        })
        if (!supplier) return setError("Selecione o fornecedor")
        if (lines.length === 0) return setError("Adicione pelo menos um produto")
        if (hasLineError) return setError("Confira a quantidade e o custo dos itens")
        if (!result.success) return setError(result.error.issues[0]?.message ?? "Dados inválidos")

        try {
            await onSave(result.data)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário; o formulário continua preenchido
        }
    }

    return (
        <Modal open={open} title="Nova entrada" onClose={onClose} locked={isSaving} className="max-w-3xl">
            <form onSubmit={submit} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-3">
                    <div className="flex flex-col gap-1">
                        <span className="text-[14px] text-[var(--sub-text)]">Fornecedor</span>
                        <SupplierPicker value={supplier} onChange={(value) => { setSupplier(value); setError(null) }} autoFocus={open} />
                    </div>
                    <label className="flex flex-col gap-1">
                        <span className="text-[14px] text-[var(--sub-text)]">Nota fiscal</span>
                        <input value={invoiceNumber} maxLength={60} placeholder="Opcional" onChange={(e) => setInvoiceNumber(e.target.value)} className={fieldClass} />
                    </label>
                </div>
                <div className="flex flex-col gap-2">
                    <span className="text-[14px] text-[var(--sub-text)]">Produtos</span>
                    <ProductSearch inputRef={productRef} onSelect={addProduct} />
                    {lines.length === 0 ? (
                        <p className="py-6 text-center text-[var(--sub-text)] border-2 border-dashed border-[var(--foreground)] rounded-[15px]">
                            Busque pelo código ou nome para adicionar os produtos recebidos
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="text-left text-[14px] text-[var(--sub-text)]">
                                        <th className="p-2 font-normal">Produto</th>
                                        <th className="p-2 font-normal w-24">Qtd.</th>
                                        <th className="p-2 font-normal w-32">Custo un. (R$)</th>
                                        <th className="p-2 font-normal text-right">Total</th>
                                        <th className="p-2 w-8" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {parsed.map(({ line, quantity, unitCost, quantityError, costError }) => {
                                        const costChanged = !costError && toCents(unitCost) !== toCents(line.product.unitCost)
                                        return (
                                            <tr key={line.product.id} className="border-t-2 border-[var(--foreground)] align-top">
                                                <td className="p-2">
                                                    <div className="flex flex-col">
                                                        <span>{line.product.name}</span>
                                                        <span className="text-[13px] text-[var(--sub-text)]">
                                                            Cód. {line.product.code} · {formatQuantity(line.product.quantityInStock, line.product.unit)} em estoque
                                                            {costChanged && ` · custo atual ${formatCurrency(line.product.unitCost)}`}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="p-2">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step={allowsFraction(line.product.unit) ? "0.001" : 1}
                                                        inputMode="decimal"
                                                        aria-label={`Quantidade de ${line.product.name}`}
                                                        aria-invalid={quantityError}
                                                        value={line.quantityText}
                                                        onChange={(e) => updateLine(line.product.id, { quantityText: e.target.value })}
                                                        className={`${fieldClass} ${quantityError ? "border-red-400" : ""}`}
                                                    />
                                                </td>
                                                <td className="p-2">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step="0.01"
                                                        inputMode="decimal"
                                                        aria-label={`Custo unitário de ${line.product.name}`}
                                                        aria-invalid={costError}
                                                        value={line.unitCostText}
                                                        onChange={(e) => updateLine(line.product.id, { unitCostText: e.target.value })}
                                                        className={`${fieldClass} ${costError ? "border-red-400" : ""}`}
                                                    />
                                                </td>
                                                <td className="p-2 text-right whitespace-nowrap pt-4">{formatCurrency(lineTotal(unitCost, quantity))}</td>
                                                <td className="p-2 pt-4">
                                                    <button
                                                        type="button"
                                                        aria-label={`Remover ${line.product.name}`}
                                                        onClick={() => setLines(prev => prev.filter(l => l.product.id !== line.product.id))}
                                                        className="text-[var(--sub-text)] hover:text-red-400 transition-fast cursor-pointer"
                                                    >
                                                        ✕
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                <label className="flex flex-col gap-1">
                    <span className="text-[14px] text-[var(--sub-text)]">Observações</span>
                    <textarea value={notes} rows={2} maxLength={500} placeholder="Opcional" onChange={(e) => setNotes(e.target.value)} className={`${fieldClass} resize-none`} />
                </label>
                <label className="flex flex-row items-center gap-2 cursor-pointer w-fit">
                    <input type="checkbox" checked={updateCost} onChange={(e) => setUpdateCost(e.target.checked)} className="accent-[var(--text-head)] w-4 h-4" />
                    <span>Atualizar o custo dos produtos com o valor desta entrada</span>
                </label>
                <div className="flex flex-col gap-3">
                    <label className="flex flex-row items-center gap-2 cursor-pointer w-fit">
                        <input type="checkbox" checked={isCredit} onChange={(e) => setIsCredit(e.target.checked)} className="accent-[var(--text-head)] w-4 h-4" />
                        <span>Compra a prazo: gerar contas a pagar</span>
                    </label>
                    {isCredit && (
                        <div className="grid grid-cols-2 gap-3 max-w-[420px]">
                            <label className="flex flex-col gap-1">
                                <span className="text-[14px] text-[var(--sub-text)]">Primeiro vencimento</span>
                                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={fieldClass} />
                            </label>
                            <label className="flex flex-col gap-1">
                                <span className="text-[14px] text-[var(--sub-text)]">Parcelas mensais</span>
                                <input type="number" min={1} max={36} step={1} value={installments} onChange={(e) => setInstallments(e.target.value)} className={fieldClass} />
                            </label>
                        </div>
                    )}
                </div>
                <div className="flex flex-row items-center justify-between bg-[var(--foreground)] p-4 rounded-[15px]">
                    <span className="text-[var(--sub-text)]">
                        {lines.length} {lines.length === 1 ? "produto" : "produtos"} · {units} un
                    </span>
                    <span className="text-2xl font-semibold text-[var(--text-head)]">{formatCurrency(total)}</span>
                </div>
                {error && <p role="alert" className="text-[14px] text-red-400">{error}</p>}
                <div className="flex flex-row justify-end gap-2">
                    <button type="button" onClick={onClose} disabled={isSaving} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={isSaving} className={modalPrimaryButton}>
                        {isSaving ? "Registrando" : "Registrar entrada"}
                    </button>
                </div>
            </form>
        </Modal>
    )
}