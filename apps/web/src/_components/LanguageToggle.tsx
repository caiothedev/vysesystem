"use client"

import Image from "next/image"
import { useState, useEffect, useRef } from "react"

export default function Footer() {
    const [isOpen, setIsOpen] = useState(false)
    const dropdownRef = useRef<HTMLDivElement | null>(null)

    return (
        <div ref={dropdownRef} className="relative">
            <button
                type="button"
                aria-haspopup="listbox"
                className="flex flex-row items-center gap-[7.5px] bg-[transparent] cursor-pointer group"
            >
                <Image src="" alt="" width={100} height={60} className="rounded-[3px] w-[35px] h-auto aspect-[10/6] bg-[var(--color-cover-background)] select-none group-hover:brightness-75 transition-normal" draggable={false} />
            </button>
            <ul role="listbox"></ul>
        </div>
    )
}