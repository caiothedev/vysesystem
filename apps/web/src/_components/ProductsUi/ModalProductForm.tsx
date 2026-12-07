"use client"

import { useEffect } from "react"
import { Product } from "@vysesystem/types"
import { productSchema, type ProductInput } from "@/_lib/schemas"
import { toNumber, useEntityForm } from "@/_hooks/use-entity-form"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    open: boolean
    // null: novo produto; senão, edição
    product: Product | null
    isSaving: boolean
    onClose: () => void
    onSave: (input: ProductInput) => Promise<void>
}

type ProductForm = {
    code: string
    name: string
    finalPrice: string
    unitCost: string
    quantityInStock: string
    weight: string
}

const EMPTY: ProductForm = { code: "", name: "", finalPrice: "", unitCost: "", quantityInStock: "", weight: "" }

function toForm(product: Product | null): ProductForm {
    if (!product) return EMPTY
    return {
        code: String(product.code),
        name: product.name,
        finalPrice: String(product.finalPrice),
        unitCost: String(product.unitCost),
        quantityInStock: String(product.quantityInStock),
        weight: product.weight ? String(product.weight) : "",
    }
}

// Cadastro e edição de produto. Na edição o estoque não aparece: mudanças de estoque
// passam pelo "Ajustar estoque", que pede o motivo e fica no histórico
export default function ModalProductForm({ open, product, isSaving, onClose, onSave }: Props) {
    const isEditing = product !== null
    const { values, errors, field, validate, reset } = useEntityForm({
        schema: productSchema,
        initialValues: EMPTY,
        toInput: (form: ProductForm): ProductInput => ({
            code: toNumber(form.code),
            name: form.name,
            finalPrice: toNumber(form.finalPrice) as number,
            unitCost: toNumber(form.unitCost) as number,
            quantityInStock: isEditing ? undefined : toNumber(form.quantityInStock),
            weight: toNumber(form.weight),
        }),
    })

    useEffect(() => {
        if (open) reset(toForm(product))
    }, [open, product, reset])

    const price = toNumber(values.finalPrice)
    const cost = toNumber(values.unitCost)
    const margin = price && cost !== undefined && !Number.isNaN(price) && !Number.isNaN(cost) && price > 0
        ? Math.round(((price - cost) / price) * 1000) / 10
        : null

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSaving) return
        const input = validate()
        if (!input) return

        try {
            await onSave(input)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário; o modal continua aberto para nova tentativa
        }
    }

    return (
        <Modal open={open} title={isEditing ? "Editar Produto" : "Adicionar Produto"} onClose={onClose} locked={isSaving} className="max-w-lg">
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <div className="grid grid-cols-[120px_1fr] gap-3">
                    <FormField label="Código" error={errors.code}>
                        <input {...field("code")} inputMode="numeric" placeholder="Automático" className={fieldClass} />
                    </FormField>
                    <FormField label="Nome" error={errors.name}>
                        <input {...field("name")} autoFocus className={fieldClass} />
                    </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <FormField label="Preço de venda (R$)" error={errors.finalPrice}>
                        <input {...field("finalPrice")} inputMode="decimal" placeholder="0,00" className={fieldClass} />
                    </FormField>
                    <FormField label="Custo unitário (R$)" error={errors.unitCost}>
                        <input {...field("unitCost")} inputMode="decimal" placeholder="0,00" className={fieldClass} />
                    </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {isEditing ? (
                        <div className="flex flex-col gap-1">
                            <span className="text-[14px] text-[var(--sub-text)]">Estoque</span>
                            <span className="px-3 py-2">{product.quantityInStock} un</span>
                        </div>
                    ) : (
                        <FormField label="Estoque inicial" error={errors.quantityInStock}>
                            <input {...field("quantityInStock")} inputMode="numeric" placeholder="0" className={fieldClass} />
                        </FormField>
                    )}
                    <FormField label="Peso (kg)" error={errors.weight}>
                        <input {...field("weight")} inputMode="decimal" placeholder="0" className={fieldClass} />
                    </FormField>
                </div>
                <span className="text-[14px] text-[var(--sub-text)]">
                    Margem: {margin === null ? "-" : <span className={margin < 0 ? "text-red-400" : "text-[var(--text)]"}>{margin.toLocaleString("pt-BR")}%</span>}
                </span>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={isSaving} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={isSaving} className={modalPrimaryButton}>{isSaving ? "Salvando" : "Salvar"}</button>
                </div>
            </form>
        </Modal>
    )
}