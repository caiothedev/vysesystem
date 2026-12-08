"use client"

import Link from "next/link"
import GithubStarsButton from "../GithubStarsButton"
import LanguageToggle from "../LanguageToggle"

export default function Footer() {
    const currentYear = new Date().getFullYear()
    
    return (
        <footer className="flex flex-col gap-16 max-[1280px]:gap-12 max-[1024px]:gap-8 p-8 max-[512px]:p-6">
            <div className="flex flex-row flex-wrap gap-32 max-[1280px]:gap-24 max-[1024px]:gap-18 max-[768px]:gap-8">
                <img src="/logo.png" alt="Vysesystem" className="h-[45px] max-[1280px]:h-[38px] max-[768px]:h-[32px] hover:brightness-75 transition-fast" />
                <div className="flex flex-row flex-wrap gap-x-32 gap-y-8 max-[1024px]:gap-y-6 max-[1280px]:gap-x-24 max-[1024px]:gap-x-18 max-[768px]:gap-x-8">
                    <nav className="flex flex-col gap-2 max-[1024px]:gap-1.5">
                        <span className="text-[var(--sub-text)]">Conta</span>
                        <Link href="/register" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Cadastre-se</Link>
                        <Link href="/login" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Login</Link>
                    </nav>
                    <nav className="flex flex-col gap-2 max-[1024px]:gap-1.5">
                        <span className="text-[var(--sub-text)]">Plataforma</span>
                        <Link href="/why" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Por que usar?</Link>
                        <Link href="/documentation" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Documentação</Link>
                        <Link href="/dashboard" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Acessar a Plataforma</Link>
                    </nav>
                    <nav className="flex flex-col gap-2 max-[1024px]:gap-1.5">
                        <span className="text-[var(--sub-text)]">Empresa</span>
                        <Link href="/redefine" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Manifesto</Link>
                        <Link href="/clients" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Clientes</Link>
                        <Link href="/careers" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Carreiras</Link>
                    </nav>
                    <nav className="flex flex-col gap-2 max-[1024px]:gap-1.5">
                        <span className="text-[var(--sub-text)]">Suporte</span>
                        <Link href="/terms" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Termos de Uso</Link>
                        <Link href="/privacy" className="text-[18px] max-[1280px]:text-[16px] transition-normal hover:text-[var(--sub-text)]">Política de Privacidade</Link>
                    </nav>
                </div>
            </div>
            <div className="flex flex-row flex-wrap-reverse items-center justify-between gap-4">
                <span className="text-[14px] text-[var(--sub-text)]">Copyright © {currentYear} Vysesystem - Desenvolvido por Caiothedev</span>
                <div className="flex flex-row items-center justify-end gap-4">
                    <GithubStarsButton />
                    <LanguageToggle />
                </div>
            </div>
        </footer>
    )
}