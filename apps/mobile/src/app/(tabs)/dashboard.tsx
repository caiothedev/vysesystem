import { View } from "react-native"
import { useQuery } from "@tanstack/react-query"
import { getCurrentCashRegister, getSales, getSalesReport } from "@vysesystem/api-client"
import { useActiveCompany, useAuth } from "@/lib/auth"
import { formatCurrency, formatDateTime, periodStarts } from "@/lib/format"
import { canSeeReports } from "@/lib/permissions"
import { colors } from "@/lib/theme"
import { AppText, Card, EmptyState, ErrorState, Header, Loading, Row, Screen, StatCard, StatusDot } from "@/components/ui"
import SaleRow from "@/components/SaleRow"

export default function DashboardScreen() {
    const { user } = useAuth()
    const company = useActiveCompany()
    const showReports = canSeeReports(user?.activeRole)

    const cash = useQuery({ queryKey: ["cash-register", "current"], queryFn: getCurrentCashRegister })
    const report = useQuery({
        queryKey: ["sales", "report", "dashboard"],
        queryFn: () => {
            const starts = periodStarts()
            return getSalesReport({ todayStart: starts.today, weekStart: starts.week, monthStart: starts.month, periodStart: starts.today })
        },
        enabled: showReports,
    })
    const latest = useQuery({ queryKey: ["sales", "list", "latest"], queryFn: () => getSales({ pageSize: 5 }) })

    const refreshing = cash.isRefetching || report.isRefetching || latest.isRefetching
    function refresh() {
        cash.refetch()
        if (showReports) report.refetch()
        latest.refetch()
    }

    const register = cash.data

    return (
        <Screen refreshing={refreshing} onRefresh={refresh}>
            <Header
                title="Painel"
                subtitle={company ? company.name : "Nenhuma empresa ativa"}
            />
            <Card outlined style={{ gap: 8 }}>
                {cash.isLoading ? (
                    <AppText muted>Carregando caixa</AppText>
                ) : cash.error ? (
                    <AppText style={{ color: colors.danger }}>Não foi possível carregar o caixa: {cash.error.message}</AppText>
                ) : register ? (
                    <>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <StatusDot color={colors.success} />
                            <AppText variant="heading">Caixa #{register.number} aberto</AppText>
                        </View>
                        <AppText variant="caption" muted>desde {formatDateTime(register.openedAt)}</AppText>
                        <Row label="Vendas no caixa" value={`${register.summary.salesCount} · ${formatCurrency(register.summary.salesTotal)}`} />
                        <Row label="Na gaveta" value={formatCurrency(register.summary.expectedCash)} valueColor={colors.textHead} />
                    </>
                ) : (
                    <>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <StatusDot color={colors.danger} />
                            <AppText variant="heading">Caixa fechado</AppText>
                        </View>
                        <AppText variant="caption" muted>Abra o caixa no PDV (web ou desktop) para registrar as vendas nele.</AppText>
                    </>
                )}
            </Card>
            {showReports && (
                report.isLoading ? <Loading /> : report.error ? (
                    <ErrorState message={report.error.message} onRetry={() => report.refetch()} />
                ) : report.data ? (
                    <View style={{ gap: 12 }}>
                        <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                            <StatCard title="Hoje" value={formatCurrency(report.data.summary.today.revenue)} description={`${report.data.summary.today.count} venda(s)`} highlight />
                            <StatCard title="Semana" value={formatCurrency(report.data.summary.week.revenue)} description={`${report.data.summary.week.count} venda(s)`} />
                        </View>
                        <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                            <StatCard title="Mês" value={formatCurrency(report.data.summary.month.revenue)} description={`${report.data.summary.month.count} venda(s)`} />
                            <StatCard title="Ticket médio hoje" value={formatCurrency(report.data.averageTicket)} />
                        </View>
                    </View>
                ) : null
            )}
            <View style={{ gap: 4 }}>
                <AppText variant="heading">Últimas vendas</AppText>
                {latest.isLoading ? <Loading /> : latest.error ? (
                    <ErrorState message={latest.error.message} onRetry={() => latest.refetch()} />
                ) : latest.data && latest.data.items.length > 0 ? (
                    latest.data.items.map(sale => <SaleRow key={sale.id} sale={sale} />)
                ) : (
                    <EmptyState message="Nenhuma venda ainda. As vendas feitas no PDV aparecem aqui." />
                )}
            </View>
        </Screen>
    )
}