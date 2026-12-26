"use client"

import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import Avatar from "@/_components/SidebarUi/Avatar"
import { useActiveCompany, useAuth } from "@/_contexts/AuthContext"
import { useCan } from "@/_hooks/use-permission"

import ModalCompanySettings from "@/_components/Modals/ModalCompanySettings"
import ModalCreateCompany from "@/_components/Modals/ModalCreateCompany"

export default function Header() {
    const { user, switchCompany } = useAuth()
    const company = useActiveCompany()
    const canManage = useCan("company.manage")
    const [isMenuOpen, setIsMenuOpen] = useState(false)
    const [isSettingsOpen, setIsSettingsOpen] = useState(false)
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [switchingTo, setSwitchingTo] = useState<string | null>(null)
    const menuRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!isMenuOpen) return
        function handlePointer(e: MouseEvent) {
            if (!menuRef.current?.contains(e.target as Node)) setIsMenuOpen(false)
        }
        function handleKey(e: KeyboardEvent) {
            if (e.key === "Escape") setIsMenuOpen(false)
        }
        document.addEventListener("mousedown", handlePointer)
        document.addEventListener("keydown", handleKey)
        return () => {
            document.removeEventListener("mousedown", handlePointer)
            document.removeEventListener("keydown", handleKey)
        }
    }, [isMenuOpen])

    if (!company || !user) return null

    async function select(companyId: string) {
        if (companyId === company?.id || switchingTo) {
            setIsMenuOpen(false)
            return
        }
        setSwitchingTo(companyId)
        try {
            await switchCompany(companyId)
            setIsMenuOpen(false)
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível trocar de empresa")
        } finally {
            setSwitchingTo(null)
        }
    }

    const itemClass = "flex flex-row items-center gap-[10px] w-full px-[12px] py-[8px] rounded-[15px] text-left transition-fast cursor-pointer hover:bg-[var(--foreground)]"

    return (
        <div ref={menuRef} className="flex w-full justify-center relative">
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                onClick={() => setIsMenuOpen(open => !open)}
                className={`flex w-full p-[12px] rounded-[15px] transition-normal cursor-pointer text-left ${isMenuOpen ? "bg-[var(--foreground)]" : "hover:bg-[var(--foreground)]"}`}
            >
                <div className="flex size-full flex-row items-center justify-start gap-[15px]">
                    <Avatar src={company.image} alt={company.name} />
                    <div className="flex flex-col items-start gap-[3px] min-w-0 flex-1">
                        <h1 className="truncate max-w-full">{company.name}</h1>
                        <div className="flex flex-row items-center gap-[5px]">
                            <div className={`size-3 rounded-full ${company.status === "open" ? "bg-green-500" : "bg-red-500"}`} />
                            <h2 className="text-[14px]">{company.status === "open" ? "Aberto" : "Fechado"}</h2>
                        </div>
                    </div>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-[var(--sub-text)] transition-normal ${isMenuOpen ? "rotate-180" : ""}`}>
                        <path d="m6 9 6 6 6-6" />
                    </svg>
                </div>
            </button>
            <div
                role="menu"
                aria-label="Empresas"
                className={`absolute top-full left-0 right-0 mt-2 z-[110] flex flex-col gap-1 p-2 rounded-2xl bg-[var(--floating-background)] border-2 border-[var(--middleground)] shadow-xl transition-fast ${isMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
            >
                <span className="px-[12px] pt-1 text-[14px] text-[var(--sub-text)]">Suas empresas</span>
                <div className="flex flex-col gap-1 max-h-[300px] overflow-y-auto">
                    {user.companies.map(item => (
                        <button
                            key={item.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={item.id === company.id}
                            disabled={switchingTo !== null}
                            onClick={() => select(item.id)}
                            className={`${itemClass} ${item.id === company.id ? "bg-[var(--middleground)] hover:bg-[var(--middleground)]" : ""}`}
                        >
                            <img src={item.image || "/uploads/profile.png"} alt="" className="size-[25px] rounded-full object-cover" />
                            <span className="truncate flex-1">{item.name}</span>
                            {switchingTo === item.id && <span className="text-[13px] text-[var(--sub-text)]">Abrindo</span>}
                        </button>
                    ))}
                </div>
                <div className="h-0.5 bg-[var(--middleground)] my-1" />
                {canManage && (
                    <button type="button" role="menuitem" onClick={() => { setIsMenuOpen(false); setIsSettingsOpen(true) }} className={itemClass}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                        Configurações da empresa
                    </button>
                )}
                <button type="button" role="menuitem" onClick={() => { setIsMenuOpen(false); setIsCreateOpen(true) }} className={itemClass}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14" />
                        <path d="M12 5v14" />
                    </svg>
                    Nova empresa
                </button>
            </div>
            <ModalCompanySettings open={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
            <ModalCreateCompany open={isCreateOpen} onClose={() => setIsCreateOpen(false)} />
        </div>
    )
}