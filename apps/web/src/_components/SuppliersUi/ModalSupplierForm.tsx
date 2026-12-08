"use client"

import { useEffect } from "react"
import { Supplier } from "@vysesystem/types"
import { supplierSchema, type SupplierInput } from "@/_lib/schemas"
import { formatCnpj } from "@/_lib/format"
import { useEntityForm } from "@/_hooks/use-entity-form"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    open: boolean
    // null: novo fornecedor; senão, edição
    supplier: Supplier | null
    isSaving: boolean
    onClose: () => void
    onSave: (input: SupplierInput) => Promise<void>
}

type SupplierForm = {
    name: string
    cnpj: string
    email: string
    phone: string
}

const EMPTY: SupplierForm = { name: "", cnpj: "", email: "", phone: "" }

function toForm(supplier: Supplier | null): SupplierForm {
    if (!supplier) return EMPTY
    return {
        name: supplier.name,
        cnpj: supplier.cnpj ? formatCnpj(supplier.cnpj) : "",
        email: supplier.email ?? "",
        phone: supplier.phone ?? "",
    }
}

// Cadastro e edição de fornecedor. Só o nome é obrigatório; campos vazios são apagados na edição
export default function ModalSupplierForm({ open, supplier, isSaving, onClose, onSave }: Props) {
    const isEditing = supplier !== null
    const { errors, field, validate, reset } = useEntityForm({
        schema: supplierSchema,
        initialValues: EMPTY,
        toInput: (form: SupplierForm): SupplierInput => ({ ...form }),
    })

    useEffect(() => {
        if (open) reset(toForm(supplier))
    }, [open, supplier, reset])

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
        <Modal open={open} title={isEditing ? "Editar Fornecedor" : "Adicionar Fornecedor"} onClose={onClose} locked={isSaving}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <FormField label="Nome" error={errors.name}>
                    <input {...field("name")} autoFocus className={fieldClass} />
                </FormField>
                <FormField label="CNPJ (opcional)" error={errors.cnpj}>
                    <input {...field("cnpj")} inputMode="numeric" placeholder="00.000.000/0000-00" className={fieldClass} />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                    <FormField label="E-mail (opcional)" error={errors.email}>
                        <input {...field("email")} type="email" className={fieldClass} />
                    </FormField>
                    <FormField label="Telefone (opcional)" error={errors.phone}>
                        <input {...field("phone")} type="tel" className={fieldClass} />
                    </FormField>
                </div>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={isSaving} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={isSaving} className={modalPrimaryButton}>{isSaving ? "Salvando" : "Salvar"}</button>
                </div>
            </form>
        </Modal>
    )
}