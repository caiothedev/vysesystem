"use client"

import { useState } from "react"
import toast from "react-hot-toast"
import { changePassword } from "@vysesystem/api-client"
import { changePasswordSchema } from "@/_lib/schemas"
import { useAuth } from "@/_contexts/AuthContext"
import { useEntityForm } from "@/_hooks/use-entity-form"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import { modalPrimaryButton } from "@/_components/Modals/Modal"

const emptyValues = { currentPassword: "", newPassword: "", confirmPassword: "" }

function ChangePasswordForm({ username }: { username: string }) {
    const [isSaving, setIsSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const { values, errors, field, validate, reset } = useEntityForm({
        schema: changePasswordSchema,
        initialValues: emptyValues,
        toInput: ({ currentPassword, newPassword }) => ({ currentPassword, newPassword }),
    })
    const confirmError = values.confirmPassword && values.confirmPassword !== values.newPassword ? "As senhas não são iguais" : undefined

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSaving) return
        const data = validate()
        if (!data || values.confirmPassword !== values.newPassword) return

        setIsSaving(true)
        setError(null)
        try {
            await changePassword(data)
            reset(emptyValues)
            toast.success("Senha alterada! Os outros dispositivos foram desconectados.")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível trocar a senha")
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px] max-w-[560px]" noValidate>
            <h3 className="text-[18px] font-medium">Trocar senha</h3>
            <span className="text-[var(--sub-text)]">Você continua conectado aqui; os outros dispositivos precisam entrar de novo.</span>
            <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
            <FormField label="Senha atual" error={errors.currentPassword}>
                <input {...field("currentPassword")} type="password" autoComplete="current-password" className={fieldClass} />
            </FormField>
            <FormField label="Nova senha" error={errors.newPassword}>
                <input {...field("newPassword")} type="password" autoComplete="new-password" className={fieldClass} />
            </FormField>
            <FormField label="Repita a nova senha" error={confirmError}>
                <input {...field("confirmPassword")} type="password" autoComplete="new-password" className={fieldClass} />
            </FormField>
            {error && <span role="alert" className="text-[13px] text-red-400">{error}</span>}
            <div className="flex justify-end">
                <button type="submit" disabled={isSaving || !values.confirmPassword} className={modalPrimaryButton}>
                    {isSaving ? "Salvando" : "Trocar senha"}
                </button>
            </div>
        </form>
    )
}

export default function MyAccountMain() {
    const { user } = useAuth()

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col">
                <h2 className="text-[var(--text)] text-[34px] font-medium">Minha conta</h2>
                <span className="text-[var(--sub-text)] text-[18px]">Gerencie seus dados e configurações da sua conta e empresas ativas.</span>
            </div>
            <ChangePasswordForm username={user?.username ?? ""} />
        </div>
    )
}
