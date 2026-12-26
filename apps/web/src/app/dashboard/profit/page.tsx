"use client"

import { useMemo, useState } from "react"
import { cn } from "@/_lib/utils"
import { formatCurrency } from "@/_lib/format"
import { formatQuantity } from "@/_lib/schemas"
import { useCan } from "@/_hooks/use-permission"
import { browserTimeZone, currentMonth } from "@/_hooks/use-fiscal"
import { useProfitReport } from "@/_hooks/use-finance"
import MonthPicker, { monthLabel } from "@/_components/SalesUi/MonthPicker"
import StatCard from "@/_components/SalesUi/StatCard"

function percentOf(value: number, total: number) {
    return total > 0 ? `${((value / total) * 100).toFixed(1).replace(".", ",")}%` : "-"
}

function MoneyCell({ value }: { value: number }) {
    return (
        <td className={cn("p-2 text-right whitespace-nowrap", value === 0 && "text-[var(--sub-text)]", value < 0 && "text-red-400")}>
            {formatCurrency(value)}
        </td>
    )
}

// Quanto sobrou no mês: receita líquida menos o custo do que foi vendido e as despesas
export default function Profit() {
    const canRead = useCan("finance.manage")
    const timeZone = useMemo(browserTimeZone, [])
    const thisMonth = useMemo(() => currentMonth(), [])
    const [month, setMonth] = useState(thisMonth)
    const { data, isLoading, isFetching, error } = useProfitReport({ month, timeZone }, { enabled: canRead })
    const isStale = isFetching && data?.month !== month

    if (!canRead) {
        return (
            <div className="w-full h-full flex items-center justify-center p-[18px] text-[var(--sub-text)]">
                Seu papel nesta empresa não tem acesso ao relatório de lucro.
            </div>
        )
    }

    const current = data?.current

    return (
        <div className="w-full h-full flex flex-col gap-[15px] p-[18px] overflow-y-auto">
            <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold">Lucro</h2>
                <span className="text-[var(--sub-text)]">O que sobrou das vendas depois do custo dos produtos e das despesas do mês.</span>
            </div>
            <MonthPicker month={month} thisMonth={thisMonth} onChange={setMonth} />

            {isLoading && <span className="text-[var(--sub-text)]">Carregando relatório</span>}
            {error && <span role="alert" className="text-red-500">Não foi possível carregar o relatório: {error.message}</span>}

            {current && data && (
                <div className={cn("flex flex-col gap-[15px] transition-fast", isStale && "opacity-60")}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        <StatCard title="Receita líquida" value={formatCurrency(current.netRevenue)} description="Vendas menos devoluções" />
                        <StatCard title="Lucro bruto" value={formatCurrency(current.grossProfit)} description={`Margem de ${percentOf(current.grossProfit, current.netRevenue)} · custo ${formatCurrency(current.costOfGoods)}`} />
                        <StatCard title="Despesas" value={formatCurrency(current.expenses)} description={current.otherIncome > 0 ? `Outras receitas: ${formatCurrency(current.otherIncome)}` : "Contas a pagar com vencimento no mês"} />
                        <StatCard title="Lucro líquido" value={formatCurrency(current.netProfit)} description={`Margem de ${percentOf(current.netProfit, current.netRevenue)}`} highlight />
                    </div>

                    {current.itemsWithoutCost > 0 && (
                        <p role="status" className="p-4 border-2 border-[var(--foreground)] rounded-[15px] text-yellow-500">
                            {current.itemsWithoutCost === 1 ? "1 item vendido não tinha" : `${current.itemsWithoutCost} itens vendidos não tinham`} custo cadastrado, então o lucro real é menor que o mostrado. Preencha o custo dos produtos no cadastro.
                        </p>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4 items-start">
                        <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                            <h3 className="text-[18px] font-medium">Produtos que mais deram lucro</h3>
                            {data.topProducts.length === 0 ? (
                                <span className="text-[var(--sub-text)] py-4 text-center">Nenhuma venda concluída no mês.</span>
                            ) : (
                                <div className="relative w-full overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr>
                                                <th className="p-2 text-left">Produto</th>
                                                <th className="p-2 text-right">Vendido</th>
                                                <th className="p-2 text-right">Receita</th>
                                                <th className="p-2 text-right">Lucro</th>
                                                <th className="p-2 text-right">Margem</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {data.topProducts.map(product => (
                                                <tr key={product.id} className="border-t-2 border-[var(--foreground)]">
                                                    <td className="p-2">{product.name}</td>
                                                    <td className="p-2 text-right whitespace-nowrap">{formatQuantity(product.quantity)}</td>
                                                    <MoneyCell value={product.revenue} />
                                                    <MoneyCell value={product.profit} />
                                                    <td className="p-2 text-right whitespace-nowrap text-[var(--sub-text)]">{percentOf(product.profit, product.revenue)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                            <h3 className="text-[18px] font-medium">Despesas por categoria</h3>
                            {data.expensesByCategory.length === 0 ? (
                                <span className="text-[var(--sub-text)] py-4 text-center">Nenhuma despesa com vencimento no mês.</span>
                            ) : (
                                <ul className="flex flex-col gap-2">
                                    {data.expensesByCategory.map(entry => (
                                        <li key={entry.category} className="flex flex-row justify-between gap-3">
                                            <span>{entry.category || "Sem categoria"}</span>
                                            <span className="whitespace-nowrap">{formatCurrency(entry.amount)}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                        <h3 className="text-[18px] font-medium">Últimos 12 meses</h3>
                        <div className="relative w-full overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr>
                                        <th className="p-2 text-left">Mês</th>
                                        <th className="p-2 text-right">Receita</th>
                                        <th className="p-2 text-right">Custo</th>
                                        <th className="p-2 text-right">Despesas</th>
                                        <th className="p-2 text-right">Outras receitas</th>
                                        <th className="p-2 text-right">Lucro líquido</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.months.map(entry => (
                                        <tr key={entry.month} className={cn("border-t-2 border-[var(--foreground)]", entry.month === month && "bg-[var(--foreground)]")}>
                                            <td className="p-2 whitespace-nowrap">
                                                <button type="button" onClick={() => setMonth(entry.month)} className="cursor-pointer text-left">{monthLabel(entry.month)}</button>
                                            </td>
                                            <MoneyCell value={entry.netRevenue} />
                                            <MoneyCell value={entry.costOfGoods} />
                                            <MoneyCell value={entry.expenses} />
                                            <MoneyCell value={entry.otherIncome} />
                                            <MoneyCell value={entry.netProfit} />
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <p className="text-sm text-[var(--sub-text)]">
                        As vendas contam pela data da venda, mesmo as fiadas, e as contas pelo vencimento, pagas ou não.
                        Compras de mercadoria não entram como despesa: o custo delas aparece quando o produto é vendido.
                        O custo de vendas antigas foi estimado pelo custo atual do produto.
                    </p>
                </div>
            )}
        </div>
    )
}
