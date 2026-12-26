"use client"

import { useEffect } from "react"
import { Product } from "@vysesystem/types"
import { allowsFraction, formatQuantity, productSchema, type ProductInput } from "@/_lib/schemas"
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
    barcode: string
    name: string
    finalPrice: string
    unitCost: string
    quantityInStock: string
    minStock: string
    weight: string
    ncm: string
    cfop: string
    icmsSituation: string
    icmsOrigin: string
    unit: string
}

const EMPTY: ProductForm = {
    code: "", barcode: "", name: "", finalPrice: "", unitCost: "", quantityInStock: "", minStock: "", weight: "",
    ncm: "", cfop: "5102", icmsSituation: "102", icmsOrigin: "0", unit: "UN",
}

// Origem da mercadoria (tabela da SEFAZ); as mais comuns no varejo
const ICMS_ORIGINS = [
    { value: "0", label: "0 - Nacional" },
    { value: "1", label: "1 - Estrangeira (importação direta)" },
    { value: "2", label: "2 - Estrangeira (mercado interno)" },
    { value: "3", label: "3 - Nacional, importado de 40% a 70%" },
    { value: "4", label: "4 - Nacional, processo produtivo básico" },
    { value: "5", label: "5 - Nacional, importado até 40%" },
    { value: "6", label: "6 - Estrangeira sem similar (importação direta)" },
    { value: "7", label: "7 - Estrangeira sem similar (mercado interno)" },
    { value: "8", label: "8 - Nacional, importado acima de 70%" },
]

function toForm(product: Product | null): ProductForm {
    if (!product) return EMPTY
    return {
        code: String(product.code),
        barcode: product.barcode ?? "",
        name: product.name,
        finalPrice: String(product.finalPrice),
        unitCost: String(product.unitCost),
        quantityInStock: String(product.quantityInStock),
        minStock: product.minStock ? String(product.minStock) : "",
        weight: product.weight ? String(product.weight) : "",
        ncm: product.ncm,
        cfop: product.cfop,
        icmsSituation: product.icmsSituation,
        icmsOrigin: String(product.icmsOrigin),
        unit: product.unit,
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
            barcode: form.barcode,
            name: form.name,
            finalPrice: toNumber(form.finalPrice) as number,
            unitCost: toNumber(form.unitCost) as number,
            quantityInStock: isEditing ? undefined : toNumber(form.quantityInStock),
            minStock: toNumber(form.minStock) ?? 0,
            weight: toNumber(form.weight),
            ncm: form.ncm,
            cfop: form.cfop.trim(),
            icmsSituation: form.icmsSituation.trim(),
            icmsOrigin: Number(form.icmsOrigin),
            unit: form.unit,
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
                <div className="grid grid-cols-[1fr_120px] gap-3">
                    <FormField label="Código de barras (EAN/GTIN)" error={errors.barcode}>
                        <input
                            {...field("barcode")}
                            inputMode="numeric"
                            placeholder="Opcional"
                            // O leitor termina com Enter, que enviaria o formulário pela metade
                            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }}
                            className={fieldClass}
                        />
                    </FormField>
                    <FormField label="Unidade" error={errors.unit}>
                        <input {...field("unit")} list="product-units" className={fieldClass} />
                        <datalist id="product-units">
                            {["UN", "KG", "G", "L", "ML", "M", "CX", "PCT"].map(unit => <option key={unit} value={unit} />)}
                        </datalist>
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
                <div className="grid grid-cols-3 gap-3">
                    {isEditing ? (
                        <div className="flex flex-col gap-1">
                            <span className="text-[14px] text-[var(--sub-text)]">Estoque</span>
                            <span className="px-3 py-2">{formatQuantity(product.quantityInStock, product.unit)}</span>
                        </div>
                    ) : (
                        <FormField label="Estoque inicial" error={errors.quantityInStock}>
                            <input {...field("quantityInStock")} inputMode="decimal" placeholder="0" className={fieldClass} />
                        </FormField>
                    )}
                    <FormField label="Estoque mínimo" error={errors.minStock}>
                        <input {...field("minStock")} inputMode="decimal" placeholder="Sem alerta" className={fieldClass} />
                    </FormField>
                    <FormField label="Peso (kg)" error={errors.weight}>
                        <input {...field("weight")} inputMode="decimal" placeholder="0" className={fieldClass} />
                    </FormField>
                </div>
                <details className="group flex flex-col gap-3" open={Boolean(errors.ncm || errors.cfop || errors.icmsSituation)}>
                    <summary className="cursor-pointer list-none text-[14px] text-[var(--sub-text)] hover:text-[var(--text)] transition-fast">
                        <span className="inline-block transition-normal group-open:rotate-90 mr-2">›</span>
                        Tributação (NFC-e)
                    </summary>
                    <div className="flex flex-col gap-3 pt-3">
                        <div className="grid grid-cols-[1fr_100px] gap-3">
                            <FormField label="NCM" error={errors.ncm}>
                                <input {...field("ncm")} inputMode="numeric" placeholder="8 dígitos" className={fieldClass} />
                            </FormField>
                            <FormField label="CFOP" error={errors.cfop}>
                                <input {...field("cfop")} inputMode="numeric" className={fieldClass} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-[140px_1fr] gap-3">
                            <FormField label="CSOSN / CST" error={errors.icmsSituation}>
                                <input {...field("icmsSituation")} inputMode="numeric" className={fieldClass} />
                            </FormField>
                            <FormField label="Origem" error={errors.icmsOrigin}>
                                <select {...field("icmsOrigin")} className={fieldClass}>
                                    {ICMS_ORIGINS.map(origin => <option key={origin.value} value={origin.value} className="bg-[var(--background)]">{origin.label}</option>)}
                                </select>
                            </FormField>
                        </div>
                        <span className="text-[13px] text-[var(--sub-text)]">
                            Simples Nacional: CSOSN 102, 103, 300, 400 ou 500. Regime normal: CST 40, 41 ou 60. Confirme com o seu contador.
                        </span>
                    </div>
                </details>
                {allowsFraction(values.unit) && (
                    <span className="text-[14px] text-[var(--sub-text)]">
                        Vendido por {values.unit.trim().toUpperCase()}: o preço é por {values.unit.trim().toLowerCase()} e a quantidade aceita até 3 casas (0,350).
                    </span>
                )}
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