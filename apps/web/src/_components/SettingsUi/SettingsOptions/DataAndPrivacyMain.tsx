"use client"

import { useState } from "react"
import toast from "react-hot-toast"
import { deleteAccount } from "@vysesystem/api-client"
import { useAuth } from "@/_contexts/AuthContext"
import FormField, { fieldClass } from "@/_components/Modals/FormField"

const CONFIRM_WORD = "EXCLUIR"

export default function DataAndPrivacyMain() {
    const { user } = useAuth()
    const [password, setPassword] = useState("")
    const [confirmText, setConfirmText] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)

    const canDelete = password.length > 0 && confirmText.trim().toUpperCase() === CONFIRM_WORD && !isDeleting

    async function submitDelete(e: React.FormEvent) {
        e.preventDefault()
        if (!canDelete) return

        setIsDeleting(true)
        setError(null)
        try {
            await deleteAccount(password)
            // Navegação completa: a sessão acabou e o estado do app precisa ser descartado
            window.location.assign("/account-deleted")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível excluir a conta")
            setIsDeleting(false)
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col">
                <h2 className="text-[var(--text)] text-[34px] font-medium">Dados e Privacidade</h2>
                <span className="text-[var(--sub-text)] text-[18px]">Controle como seus dados são armazenados, utilizados e protegidos.</span>
            </div>
            <section className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px] max-w-[560px]">
                <h3 className="text-[18px] font-medium">Exportar meus dados</h3>
                <span className="text-[var(--sub-text)]">
                    Baixe um arquivo JSON com seu perfil, as empresas das quais você participa e, nas empresas em que você é proprietário,
                    todos os cadastros, vendas, compras, movimentações de estoque e caixas.
                </span>
                <div className="flex justify-end">
                    <a
                        href="/api/me/export"
                        download
                        onClick={() => toast.success("Preparando o arquivo. O download começa em instantes.")}
                        className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast"
                    >
                        Baixar meus dados
                    </a>
                </div>
            </section>
            <section className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px] max-w-[560px]">
                <h3 className="text-[18px] font-medium text-red-400">Excluir conta</h3>
                <ul className="flex flex-col gap-1 text-[var(--sub-text)]">
                    <li>• Empresas em que você é o único membro são apagadas com todos os dados.</li>
                    <li>• Se você é o único proprietário de uma empresa com outros membros, promova alguém a proprietário antes.</li>
                    <li>• Vendas, caixas e registros de auditoria das outras empresas continuam lá, com seu nome gravado.</li>
                    <li>• A exclusão não pode ser desfeita. Considere exportar seus dados primeiro.</li>
                </ul>
                <form onSubmit={submitDelete} className="flex flex-col gap-3">
                    <input type="text" name="username" autoComplete="username" value={user?.username ?? ""} readOnly hidden />
                    <FormField label="Sua senha">
                        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass} />
                    </FormField>
                    <FormField label={`Digite ${CONFIRM_WORD} para confirmar`}>
                        <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className={fieldClass} />
                    </FormField>
                    {error && <span role="alert" className="text-[13px] text-red-400">{error}</span>}
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={!canDelete}
                            className="px-4 py-2 rounded-[15px] border-2 border-red-400 text-red-400 enabled:hover:bg-red-400 enabled:hover:text-[var(--background)] transition-fast disabled:border-[var(--foreground)] disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer"
                        >
                            {isDeleting ? "Excluindo" : "Excluir minha conta"}
                        </button>
                    </div>
                </form>
            </section>
        </div>
    )
}