import { useState } from "react"
import { View } from "react-native"
import { useQuery } from "@tanstack/react-query"
import type { RankingEntry } from "@vysesystem/types"
import { getSalesReport } from "@vysesystem/api-client"
import { useAuth } from "@/lib/auth"
import { formatCurrency, paymentMethodLabels, periodStarts } from "@/lib/format"
import { canSeeReports } from "@/lib/permissions"
import { AppText, Bar, Card, EmptyState, ErrorState, Header, Loading, Row, Screen, Segmented, StatCard } from "@/components/ui"

type Period = "today" | "week" | "month" | "all"

const PERIODS: { label: string, value: Period }[] = [
    { label: "Hoje", value: "today" },
    { label: "Semana", value: "week" },
    { label: "Mês", value: "month" },
    { label: "Tudo", value: "all" },
]

function Ranking({ title, entries, empty }: { title: string, entries: RankingEntry[], empty: string }) {
    return (
        <Card outlined style={{ gap: 10 }}>
            <AppText variant="heading">{title}</AppText>
            {entries.length === 0 ? <AppText variant="caption" muted>{empty}</AppText> : entries.slice(0, 5).map((entry, index) => (
                <View key={entry.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <AppText variant="caption" muted style={{ width: 20 }}>{index + 1}º</AppText>
                    <View style={{ flex: 1 }}>
                        <AppText numberOfLines={1}>{entry.name}</AppText>
                        <AppText variant="small" muted>{entry.count} venda(s)</AppText>
                    </View>
                    <AppText>{formatCurrency(entry.value)}</AppText>
                </View>
            ))}
        </Card>
    )
}

export default function SalesScreen() {
    const { user } = useAuth()
    const allowed = canSeeReports(user?.activeRole)
    const [period, setPeriod] = useState<Period>("month")

    const report = useQuery({
        queryKey: ["sales", "report", period],
        queryFn: () => {
            const starts = periodStarts()
            const periodStart = period === "all" ? undefined : starts[period]
            return getSalesReport({ todayStart: starts.today, weekStart: starts.week, monthStart: starts.month, periodStart })
        },
        enabled: allowed,
    })

    if (!allowed) {
        return (
            <Screen>
                <Header title="Vendas" subtitle="Desempenho das vendas concluídas." />
                <EmptyState message="Os relatórios de vendas ficam com o gerente e o proprietário da empresa." />
            </Screen>
        )
    }

    const data = report.data
    const totalPayments = data?.paymentMethods.reduce((sum, method) => sum + method.revenue, 0) ?? 0

    return (
        <Screen refreshing={report.isRefetching} onRefresh={() => report.refetch()}>
            <Header title="Vendas" subtitle="Desempenho das vendas concluídas." />
            <Segmented options={PERIODS} value={period} onChange={setPeriod} />
            {report.isLoading ? <Loading /> : report.error ? (
                <ErrorState message={report.error.message} onRetry={() => report.refetch()} />
            ) : data ? (
                <>
                    <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                        <StatCard title="Faturamento" value={formatCurrency(data.summary.period.revenue)} highlight />
                        <StatCard title="Vendas" value={String(data.summary.period.count)} />
                    </View>
                    <StatCard title="Ticket médio" value={formatCurrency(data.averageTicket)} />
                    <Card outlined style={{ gap: 12 }}>
                        <AppText variant="heading">Formas de pagamento</AppText>
                        {data.paymentMethods.length === 0 ? <AppText variant="caption" muted>Sem vendas no período.</AppText> : data.paymentMethods.map(method => (
                            <View key={method.method} style={{ gap: 6 }}>
                                <Row label={`${paymentMethodLabels[method.method]} · ${method.count}`} value={formatCurrency(method.revenue)} />
                                <Bar ratio={totalPayments > 0 ? method.revenue / totalPayments : 0} />
                            </View>
                        ))}
                    </Card>
                    <Ranking title="Produtos mais vendidos" entries={data.topProducts} empty="Nenhum produto vendido no período." />
                    <Ranking title="Melhores vendedores" entries={data.topEmployees} empty="Nenhuma venda com vendedor no período." />
                    <Ranking title="Melhores clientes" entries={data.topCustomers} empty="Nenhuma venda com cliente identificado." />
                </>
            ) : null}
        </Screen>
    )
}