"use client"

import Image from "next/image"
import { useState, useEffect, useRef } from "react"

export default function Footer() {
    const [isOpen, setIsOpen] = useState(false)
    const dropdownRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!isOpen) return
        function close(event: MouseEvent) {
            if (!dropdownRef.current?.contains(event.target as Node)) setIsOpen(false)
        }
        document.addEventListener("mousedown", close)
        return () => document.removeEventListener("mousedown", close)
    }, [isOpen])

    return (
        <div ref={dropdownRef} className="relative">
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(open => !open)}
                className="flex flex-row items-center gap-[7.5px] bg-[transparent] cursor-pointer group"
            >
                <Image src="/countries/PT-BR.png" alt="Português (Brasil)" width={100} height={60} className="rounded-[3px] w-[35px] h-auto aspect-[10/6] bg-[var(--image-background)] select-none group-hover:brightness-75 transition-normal" draggable={false} />
            </button>
            {isOpen ? (
                <ul role="listbox" className="absolute bottom-full mb-2 min-w-[180px] rounded-2xl border-2 border-[var(--foreground)] bg-[var(--floating-background)] p-2 shadow-xl">
                    <li role="option" aria-selected="true" className="flex items-center gap-2 rounded-[15px] px-3 py-2 text-[14px]">
                        <Image src="/countries/PT-BR.png" alt="" width={30} height={18} className="rounded-[3px]" />
                        Português (Brasil)
                    </li>
                </ul>
            ) : null}
        </div>
    )
}