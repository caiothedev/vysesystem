"use client"

import { useEffect, useState } from "react"
import type { ClientInput } from "@/_lib/schemas"
import { Client } from "@vysesystem/types"
import { useCan } from "@/_hooks/use-permission"
import { clientTags } from "@/_lib/constants"
import CreditLimitField, { creditLimitError, parseCreditLimit } from "@/_components/Modals/CreditLimitField"
import { toClientInput } from "@/_components/Modals/ModalAddClient"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

interface Props {
    open: boolean
    client: Client | null
    onClose: () => void
    onSave: (id: string, client: ClientInput) => void | Promise<void>
}

export default function ModalEditClient({ open, client, onClose, onSave }: Props) {
    const [form, setForm] = useState<Client>({
        id: "",
        name: "",
        phone: "",
        address: "",
        neighborhood: "",
        email: "",
        tag: "",
    })

    const canManageCredit = useCan("finance.manage")
    const [creditText, setCreditText] = useState("")
    const [isSubmitting, setIsSubmitting] = useState(false)

    useEffect(() => {
        if (!client) return
        setForm(client)
        setCreditText(client.creditLimit === undefined ? "" : client.creditLimit.toFixed(2).replace(".", ","))
    }, [client])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSubmitting || !form.name || !form.email || creditLimitError(creditText)) return

        setIsSubmitting(true)
        
        try {
            await onSave(form.id, { ...toClientInput(form), ...(canManageCredit ? { creditLimit: parseCreditLimit(creditText) } : {}) })
            onClose()
        } catch {
            // O erro já foi exibido ao usuário; o modal continua aberto para nova tentativa
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div inert={!open} className={`fixed modal-overlay flex items-center justify-center p-3 transition-fast ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} onClick={onClose}>
            <form onSubmit={submit} className={`bg-[var(--background)] p-6 rounded-2xl space-y-3 w-full max-w-md transition-fast ${open ? "scale-100" : "scale-95"}`} onClick={(e) => e.stopPropagation()}>
                <h2 className="text-2xl font-semibold pb-1">Editar Cliente</h2>
                <FormField label="Nome">
                    <input
                        value={form.name}
                        onChange={e => setForm({ ...form, name: e.target.value })}
                        required
                        className={fieldClass}
                    />
                </FormField>
                <FormField label="E-mail">
                    <input
                        type="email"
                        value={form.email}
                        onChange={e => setForm({ ...form, email: e.target.value })}
                        required
                        className={fieldClass}
                    />
                </FormField>
                <FormField label="Tag">
                    <select
                        value={form.tag}
                        onChange={e => setForm({ ...form, tag: e.target.value })}
                        className={fieldClass}
                    >
                        <option value="" className="bg-[var(--background)]">Selecione a tag</option>
                        {clientTags.map(tag => (
                            <option key={tag.value} value={tag.value} className="bg-[var(--background)]">
                                {tag.label}
                            </option>
                        ))}
                    </select>
                </FormField>
                <CreditLimitField value={creditText} onChange={setCreditText} />
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer">
                        Cancelar
                    </button>
                    <button type="submit" disabled={isSubmitting} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer">
                        {isSubmitting ? "Salvando" : "Salvar"}
                    </button>
                </div>
            </form>
        </div>
    )
}