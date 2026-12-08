"use client"

import { useState } from "react"
import { useAuth } from "@/_contexts/AuthContext"

export default function ExitMain() {
    const { user, logout } = useAuth()
    const [isLeaving, setIsLeaving] = useState(false)

    async function leave() {
        setIsLeaving(true)
        await logout("/login")
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col">
                <h2 className="text-[var(--text)] text-[34px] font-medium">Sair</h2>
                <span className="text-[var(--sub-text)] text-[18px]">Encerre sua sessão com segurança.</span>
            </div>
            <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px] max-w-[560px]">
                <h3 className="text-[18px] font-medium">Sair da conta{user ? ` @${user.username}` : ""}</h3>
                <span className="text-[var(--sub-text)]">
                    A sessão é encerrada neste e em todos os outros dispositivos conectados, inclusive no app do caixa. Para entrar de novo, use seu usuário e senha.
                </span>
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={leave}
                        disabled={isLeaving}
                        className="bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer"
                    >
                        {isLeaving ? "Saindo" : "Sair"}
                    </button>
                </div>
            </div>
        </div>
    )
}