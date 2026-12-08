"use client"

import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import { z } from "zod"
import { createCompanySchema } from "@/_lib/schemas"
import { useAuth } from "@/_contexts/AuthContext"
import Modal from "@/_components/Modals/Modal"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

interface Props {
    open: boolean
    onClose: () => void
}

// Cria uma empresa nova com o usuário como proprietário; ela já vira a empresa ativa
export default function ModalCreateCompany({ open, onClose }: Props) {
    const { createCompany } = useAuth()
    const [name, setName] = useState("")
    const [cnpj, setCnpj] = useState("")
    const [errors, setErrors] = useState<{ name?: string, cnpj?: string }>({})
    const [isSubmitting, setIsSubmitting] = useState(false)

    useEffect(() => {
        if (!open) return
        setName("")
        setCnpj("")
        setErrors({})
    }, [open])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSubmitting) return

        const parsed = createCompanySchema.safeParse({ name, cnpj })
        if (!parsed.success) {
            const fields = z.flattenError(parsed.error).fieldErrors
            setErrors({ name: fields.name?.[0], cnpj: fields.cnpj?.[0] })
            return
        }

        setIsSubmitting(true)
        try {
            await createCompany(parsed.data)
            toast.success(`Empresa "${parsed.data.name}" criada`)
            onClose()
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível criar a empresa")
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Modal open={open} title="Nova empresa" onClose={onClose} locked={isSubmitting}>
            <form onSubmit={submit} className="flex flex-col gap-3">
                <span className="text-[var(--sub-text)]">Você será o proprietário. Produtos, clientes, vendas e caixas de cada empresa ficam separados.</span>
                <FormField label="Nome" error={errors.name}>
                    <input value={name} onChange={(e) => setName(e.target.value)} autoFocus className={fieldClass} />
                </FormField>
                <FormField label="CNPJ (opcional)" error={errors.cnpj}>
                    <input value={cnpj} inputMode="numeric" onChange={(e) => setCnpj(e.target.value)} placeholder="00.000.000/0000-00" className={fieldClass} />
                </FormField>
                <div className="flex justify-end gap-3 pt-1">
                    <button type="button" onClick={onClose} className="bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer">Cancelar</button>
                    <button type="submit" disabled={isSubmitting} className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer">
                        {isSubmitting ? "Criando" : "Criar empresa"}
                    </button>
                </div>
            </form>
        </Modal>
    )
}