"use client"

import { useEffect, useState } from "react"
import type { Client, FinancialEntryType, Supplier } from "@vysesystem/types"
import { createFinancialEntrySchema, type CreateFinancialEntryInput } from "@/_lib/schemas"
import { formatCurrency, localDate } from "@/_lib/format"
import { toNumber, useEntityForm } from "@/_hooks/use-entity-form"
import { useCreateFinancialEntry } from "@/_hooks/use-finance"
import ClientPicker from "@/_components/PosUi/ClientPicker"
import SupplierPicker from "@/_components/PurchasesUi/SupplierPicker"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    open: boolean
    type: FinancialEntryType
    onClose: () => void
}

type FormValues = {
    type: string
    description: string
    category: string
    amount: string
    dueDate: string
    installments: string
}

const CATEGORIES: Record<FinancialEntryType, string[]> = {
    PAYABLE: ["Aluguel", "Energia", "Água", "Internet", "Salários", "Impostos", "Manutenção", "Marketing", "Outros"],
    RECEIVABLE: ["Serviços", "Aluguel", "Reembolso", "Outros"],
}

const emptyValues = (type: FinancialEntryType): FormValues => ({ type, description: "", category: "", amount: "", dueDate: localDate(), installments: "1" })

// Conta avulsa: aluguel, energia, serviço prestado... Fiado e compras a prazo criam as próprias contas
export default function ModalFinancialEntryForm({ open, type, onClose }: Props) {
    const createEntry = useCreateFinancialEntry()
    const [client, setClient] = useState<Client | null>(null)
    const [supplier, setSupplier] = useState<Supplier | null>(null)
    const { values, errors, field, validate, reset } = useEntityForm({
        schema: createFinancialEntrySchema,
        initialValues: emptyValues(type),
        toInput: (form): CreateFinancialEntryInput => ({
            type,
            description: form.description,
            category: form.category,
            amount: toNumber(form.amount) as number,
            dueDate: form.dueDate,
            installments: toNumber(form.installments),
            clientId: type === "RECEIVABLE" ? client?.id : undefined,
            supplierId: type === "PAYABLE" ? supplier?.id : undefined,
        }),
    })

    useEffect(() => {
        if (!open) return
        reset(emptyValues(type))
        setClient(null)
        setSupplier(null)
    }, [open, type, reset])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (createEntry.isPending) return
        const data = validate()
        if (!data) return
        try {
            await createEntry.mutateAsync(data)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário; o modal continua aberto para nova tentativa
        }
    }

    const amount = toNumber(values.amount) ?? 0
    const installments = toNumber(values.installments) ?? 1

    return (
        <Modal open={open} title={type === "PAYABLE" ? "Nova Conta a Pagar" : "Nova Conta a Receber"} onClose={onClose} locked={createEntry.isPending}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <FormField label="Descrição" error={errors.description}>
                    <input {...field("description")} placeholder={type === "PAYABLE" ? "Ex.: aluguel da loja" : "Ex.: conserto de equipamento"} className={fieldClass} />
                </FormField>
                <div className="flex flex-col gap-1">
                    <span className="text-[14px] text-[var(--sub-text)]">{type === "PAYABLE" ? "Fornecedor (opcional)" : "Cliente (opcional)"}</span>
                    {type === "PAYABLE"
                        ? <SupplierPicker value={supplier} onChange={setSupplier} />
                        : <ClientPicker value={client} onChange={setClient} placeholder="Digite para buscar" />}
                </div>
                <FormField label="Categoria" error={errors.category}>
                    <input {...field("category")} list="financial-categories" placeholder="Opcional" className={fieldClass} />
                    <datalist id="financial-categories">
                        {CATEGORIES[type].map(category => <option key={category} value={category} />)}
                    </datalist>
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                    <FormField label="Valor total (R$)" error={errors.amount}>
                        <input {...field("amount")} inputMode="decimal" placeholder="0,00" className={fieldClass} />
                    </FormField>
                    <FormField label="Parcelas mensais" error={errors.installments}>
                        <input {...field("installments")} type="number" min={1} max={36} step={1} className={fieldClass} />
                    </FormField>
                </div>
                <FormField label={installments > 1 ? "Primeiro vencimento" : "Vencimento"} error={errors.dueDate}>
                    <input {...field("dueDate")} type="date" className={fieldClass} />
                </FormField>
                {installments > 1 && installments <= 36 && amount > 0 && (
                    <span className="text-[14px] text-[var(--sub-text)]">{installments} parcelas de cerca de {formatCurrency(amount / installments)}</span>
                )}
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={createEntry.isPending} className={modalPrimaryButton}>
                        {createEntry.isPending ? "Salvando" : "Salvar"}
                    </button>
                </div>
            </form>
        </Modal>
    )
}
