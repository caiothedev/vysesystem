"use client"

import { shiftMonth } from "@/_hooks/use-fiscal"

const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
const shortMonthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" })

// "2026-12" -> "Dezembro de 2026" (o dia 15 em UTC evita qualquer virada de mês por fuso)
export function monthLabel(month: string, short = false) {
    const label = (short ? shortMonthFormatter : monthFormatter).format(new Date(`${month}-15T00:00:00Z`))
    return label.charAt(0).toUpperCase() + label.slice(1)
}

const iconButton = "size-9 flex items-center justify-center rounded-full bg-[var(--foreground)] enabled:hover:bg-[var(--middleground)] disabled:text-[var(--sub-text)] enabled:cursor-pointer disabled:cursor-default transition-fast"

function Chevron({ direction }: { direction: "left" | "right" }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={direction === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
        </svg>
    )
}

interface MonthPickerProps {
    month: string
    // Mês corrente: não dá para passar dele
    thisMonth: string
    onChange: (month: string) => void
}

// Navegação entre meses dos relatórios
export default function MonthPicker({ month, thisMonth, onChange }: MonthPickerProps) {
    return (
        <div className="flex flex-row flex-wrap items-center gap-2">
            <button type="button" className={iconButton} onClick={() => onChange(shiftMonth(month, -1))} aria-label="Mês anterior">
                <Chevron direction="left" />
            </button>
            <span className="min-w-[170px] text-center text-[18px] font-medium" aria-live="polite">{monthLabel(month)}</span>
            <button type="button" className={iconButton} onClick={() => onChange(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Próximo mês">
                <Chevron direction="right" />
            </button>
            {month !== thisMonth && (
                <button type="button" onClick={() => onChange(thisMonth)} className="ml-1 px-[15px] py-[5px] border-2 border-[var(--foreground)] hover:border-[var(--middleground)] rounded-[15px] transition-normal cursor-pointer">
                    Mês atual
                </button>
            )}
        </div>
    )
}
