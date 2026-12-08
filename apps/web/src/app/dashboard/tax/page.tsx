"use client"

import { useMemo, useState } from "react"
import type { FiscalExportKind, FiscalMethodTotal, FiscalMonth } from "@vysesystem/types"
import { fiscalExportPath } from "@vysesystem/api-client"
import { cn } from "@/_lib/utils"
import { formatCurrency } from "@/_lib/format"
import { paymentMethodLabel } from "@/_lib/constants"
import { useCan } from "@/_hooks/use-permission"
import { browserTimeZone, currentMonth, shiftMonth, useFiscalReport } from "@/_hooks/use-fiscal"
import StatCard from "@/_components/SalesUi/StatCard"

const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
const shortMonthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" })

// "2026-12" -> "Dezembro de 2026" (o dia 15 em UTC evita qualquer virada de mês por fuso)
function monthLabel(month: string, short = false) {
    const label = (short ? shortMonthFormatter : monthFormatter).format(new Date(`${month}-15T00:00:00Z`))
    return label.charAt(0).toUpperCase() + label.slice(1)
}

const plural = (count: number, singular: string, pluralForm = `${singular}s`) => `${count} ${count === 1 ? singular : pluralForm}`

const iconButton = "size-9 flex items-center justify-center rounded-full bg-[var(--foreground)] enabled:hover:bg-[var(--middleground)] disabled:text-[var(--sub-text)] enabled:cursor-pointer disabled:cursor-default transition-fast"
const exportLink = "flex items-center gap-2 px-[15px] py-[5px] bg-[var(--foreground)] hover:bg-[var(--middleground)] rounded-[15px] transition-normal whitespace-nowrap"

function Chevron({ direction }: { direction: "left" | "right" }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={direction === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
        </svg>
    )
}

function DownloadIcon() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 15V3" />
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5" />
        </svg>
    )
}

// Lista de valores por forma de pagamento, com a barra proporcional ao total do mês
function MethodBreakdown({ title, entries, emptyMessage, countLabel }: {
    title: string
    entries: FiscalMethodTotal[]
    emptyMessage: string
    countLabel: (count: number) => string
}) {
    const total = entries.reduce((acc, entry) => acc + entry.amount, 0)

    return (
        <div className="flex flex-col gap-4 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
            <div className="flex flex-row items-baseline justify-between gap-3">
                <h3 className="text-[18px] font-medium">{title}</h3>
                {entries.length > 0 && <span className="text-[var(--sub-text)] whitespace-nowrap">{formatCurrency(total)}</span>}
            </div>
            {entries.length === 0 ? (
                <span className="text-[var(--sub-text)] py-4 text-center">{emptyMessage}</span>
            ) : (
                <ul className="flex flex-col gap-3">
                    {entries.map(entry => {
                        const share = total > 0 ? Math.round((entry.amount / total) * 100) : 0
                        return (
                            <li key={entry.method} className="flex flex-col gap-1">
                                <div className="flex flex-row items-baseline justify-between gap-3">
                                    <span>{paymentMethodLabel(entry.method)}</span>
                                    <span className="font-medium whitespace-nowrap">{formatCurrency(entry.amount)}</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[var(--foreground)] overflow-hidden">
                                    <div className="h-full rounded-full bg-[var(--text-head)]" style={{ width: `${share}%` }} />
                                </div>
                                <span className="text-sm text-[var(--sub-text)]">{countLabel(entry.count)} · {share}%</span>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}

function moneyCell(value: number, muted = false) {
    return (
        <td className={cn("p-2 text-right whitespace-nowrap", (muted || value === 0) && "text-[var(--sub-text)]", value < 0 && "text-red-400")}>
            {formatCurrency(value)}
        </td>
    )
}

export default function Tax() {
    const canRead = useCan("sales.report")
    const timeZone = useMemo(browserTimeZone, [])
    const thisMonth = useMemo(() => currentMonth(), [])
    const [month, setMonth] = useState(thisMonth)

    const { data, isLoading, isFetching, error } = useFiscalReport({ month, timeZone }, { enabled: canRead })
    // Enquanto o mês novo carrega, os números do anterior continuam na tela (esmaecidos)
    const isStale = isFetching && data?.month !== month

    const totals = useMemo(() => {
        const months = data?.months ?? []
        const sum = (pick: (entry: FiscalMonth) => number) => months.reduce((acc, entry) => acc + pick(entry), 0)
        return {
            salesCount: sum(entry => entry.salesCount),
            grossRevenue: sum(entry => entry.grossRevenue),
            discounts: sum(entry => entry.discounts),
            returns: sum(entry => entry.returns),
            netRevenue: sum(entry => entry.netRevenue),
            purchasesTotal: sum(entry => entry.purchasesTotal),
        }
    }, [data])

    if (!canRead) {
        return (
            <div className="w-full h-full flex items-center justify-center p-[18px] text-[var(--sub-text)]">
                Seu papel nesta empresa não tem acesso à apuração fiscal.
            </div>
        )
    }

    const current = data?.current
    const exportHref = (kind: FiscalExportKind) => fiscalExportPath({ month, timeZone, kind })

    return (
        <div className="w-full h-full flex flex-col gap-[15px] p-[18px] overflow-y-auto">
            {/* Cabeçalho: título, navegação entre meses e exportação */}
            <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold">Apuração fiscal</h2>
                <span className="text-[var(--sub-text)]">Faturamento, devoluções e compras do mês para conferir com o seu contador.</span>
            </div>
            <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                <div className="flex flex-row flex-wrap items-center gap-2">
                    <button type="button" className={iconButton} onClick={() => setMonth(prev => shiftMonth(prev, -1))} aria-label="Mês anterior">
                        <Chevron direction="left" />
                    </button>
                    <span className="min-w-[170px] text-center text-[18px] font-medium" aria-live="polite">{monthLabel(month)}</span>
                    <button type="button" className={iconButton} onClick={() => setMonth(prev => shiftMonth(prev, 1))} disabled={month >= thisMonth} aria-label="Próximo mês">
                        <Chevron direction="right" />
                    </button>
                    {month !== thisMonth && (
                        <button type="button" onClick={() => setMonth(thisMonth)} className="ml-1 px-[15px] py-[5px] border-2 border-[var(--foreground)] hover:border-[var(--middleground)] rounded-[15px] transition-normal cursor-pointer">
                            Mês atual
                        </button>
                    )}
                </div>
                <div className="flex flex-row flex-wrap items-center gap-2">
                    <a href={exportHref("sales")} download className={exportLink}>
                        <DownloadIcon /> Vendas (CSV)
                    </a>
                    <a href={exportHref("returns")} download className={exportLink}>
                        <DownloadIcon /> Devoluções (CSV)
                    </a>
                </div>
            </div>

            {isLoading && <span className="text-[var(--sub-text)]">Carregando apuração</span>}
            {error && (
                <span role="alert" className="text-red-500">Não foi possível carregar a apuração: {error.message}</span>
            )}

            {current && data && (
                <div className={cn("flex flex-col gap-[15px] transition-fast", isStale && "opacity-60")}>
                    {/* Resultado do mês */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        <StatCard
                            title="Faturamento bruto"
                            value={formatCurrency(current.grossRevenue)}
                            description={`${plural(current.salesCount, "venda concluída", "vendas concluídas")}`}
                        />
                        <StatCard
                            title="Descontos concedidos"
                            value={formatCurrency(current.discounts)}
                            description={current.grossRevenue > 0 ? `${Math.round((current.discounts / current.grossRevenue) * 1000) / 10}% do bruto`.replace(".", ",") : "Nenhum desconto"}
                        />
                        <StatCard
                            title="Devoluções"
                            value={formatCurrency(current.returns)}
                            description={plural(current.returnsCount, "devolução", "devoluções")}
                        />
                        <StatCard
                            title="Receita líquida"
                            value={formatCurrency(current.netRevenue)}
                            description={`Ticket médio ${formatCurrency(data.averageTicket)}`}
                            highlight
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        <StatCard
                            title={`Acumulado em ${month.slice(0, 4)}`}
                            value={formatCurrency(data.yearToDate)}
                            description="Receita líquida de janeiro até o mês"
                        />
                        <StatCard
                            title="Últimos 12 meses"
                            value={formatCurrency(data.last12Months)}
                            description={`${monthLabel(data.months[0].month, true)} a ${monthLabel(month, true)}`}
                        />
                        <StatCard
                            title="Compras (entradas)"
                            value={formatCurrency(current.purchasesTotal)}
                            description={plural(current.purchasesCount, "entrada recebida", "entradas recebidas")}
                        />
                        <StatCard
                            title="Vendas canceladas"
                            value={String(current.cancelledCount)}
                            description={current.cancelledCount > 0 ? `${formatCurrency(current.cancelledTotal)} fora do faturamento` : "Nenhuma no mês"}
                        />
                    </div>

                    {/* Formas de pagamento */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <MethodBreakdown
                            title="Recebido por forma de pagamento"
                            entries={data.payments}
                            emptyMessage="Nenhuma venda concluída no mês."
                            countLabel={count => plural(count, "venda")}
                        />
                        <MethodBreakdown
                            title="Reembolsado por forma"
                            entries={data.refunds}
                            emptyMessage="Nenhuma devolução no mês."
                            countLabel={count => plural(count, "devolução", "devoluções")}
                        />
                    </div>

                    {/* Histórico */}
                    <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                        <div className="flex flex-col">
                            <h3 className="text-[18px] font-medium">Últimos 12 meses</h3>
                            <span className="text-sm text-[var(--sub-text)]">Clique em um mês para ver a apuração dele.</span>
                        </div>
                        <div className="relative w-full overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr>
                                        <th className="p-2 text-left">Mês</th>
                                        <th className="p-2 text-right">Vendas</th>
                                        <th className="p-2 text-right">Bruto</th>
                                        <th className="p-2 text-right">Descontos</th>
                                        <th className="p-2 text-right">Devoluções</th>
                                        <th className="p-2 text-right">Líquido</th>
                                        <th className="p-2 text-right">Compras</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.months.map(entry => {
                                        const selected = entry.month === month
                                        return (
                                            <tr
                                                key={entry.month}
                                                onClick={() => setMonth(entry.month)}
                                                aria-selected={selected}
                                                className={cn(
                                                    "border-t-2 border-[var(--foreground)] cursor-pointer transition-fast",
                                                    selected ? "bg-[var(--foreground)]" : "hover:bg-[var(--second-background)]",
                                                )}
                                            >
                                                <td className="p-2 whitespace-nowrap">
                                                    <button type="button" onClick={() => setMonth(entry.month)} className="cursor-pointer text-left">
                                                        {monthLabel(entry.month)}
                                                    </button>
                                                </td>
                                                <td className={cn("p-2 text-right", entry.salesCount === 0 && "text-[var(--sub-text)]")}>{entry.salesCount}</td>
                                                {moneyCell(entry.grossRevenue)}
                                                {moneyCell(entry.discounts)}
                                                {moneyCell(entry.returns)}
                                                {moneyCell(entry.netRevenue)}
                                                {moneyCell(entry.purchasesTotal)}
                                            </tr>
                                        )
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t-2 border-[var(--middleground)] font-medium">
                                        <td className="p-2">Total</td>
                                        <td className="p-2 text-right">{totals.salesCount}</td>
                                        {moneyCell(totals.grossRevenue)}
                                        {moneyCell(totals.discounts)}
                                        {moneyCell(totals.returns)}
                                        {moneyCell(totals.netRevenue)}
                                        {moneyCell(totals.purchasesTotal)}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>

                    <p className="text-sm text-[var(--sub-text)]">
                        Valores para conferência: não substituem a escrituração nem a emissão de notas fiscais.
                        As vendas contam pela data da venda e as devoluções pela data em que foram feitas; vendas pendentes não entram.
                        Horários no fuso {data.timeZone}.
                    </p>
                </div>
            )}
        </div>
    )
}