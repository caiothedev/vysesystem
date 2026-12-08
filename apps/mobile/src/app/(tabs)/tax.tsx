import { useState } from "react"
import { Pressable, View } from "react-native"
import { Feather } from "@expo/vector-icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { getFiscalReport } from "@vysesystem/api-client"
import { useAuth } from "@/lib/auth"
import { currentMonth, deviceTimeZone, formatCurrency, formatMonth, formatShortMonth, paymentMethodLabels, shiftMonth } from "@/lib/format"
import { canSeeReports } from "@/lib/permissions"
import { colors } from "@/lib/theme"
import { AppText, Bar, Card, Divider, EmptyState, ErrorState, Header, Loading, Row, Screen, StatCard } from "@/components/ui"

function MonthButton({ icon, label, disabled, onPress }: { icon: "chevron-left" | "chevron-right", label: string, disabled?: boolean, onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={8}
            style={({ pressed }) => ({
                width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
                backgroundColor: pressed ? colors.middleground : colors.foreground, opacity: disabled ? 0.5 : 1,
            })}
        >
            <Feather name={icon} size={20} color={disabled ? colors.subText : colors.text} />
        </Pressable>
    )
}

export default function TaxScreen() {
    const { user } = useAuth()
    const allowed = canSeeReports(user?.activeRole)
    const [month, setMonth] = useState(currentMonth)
    const isCurrent = month >= currentMonth()

    const report = useQuery({
        queryKey: ["fiscal", month],
        queryFn: () => getFiscalReport({ month, timeZone: deviceTimeZone() }),
        placeholderData: keepPreviousData,
        enabled: allowed,
    })

    if (!allowed) {
        return (
            <Screen>
                <Header title="Fiscal" subtitle="Fechamento mensal das vendas." />
                <EmptyState message="O relatório fiscal fica com o gerente e o proprietário da empresa." />
            </Screen>
        )
    }

    const data = report.data
    const current = data?.current
    const peak = Math.max(0, ...(data?.months.map(item => item.netRevenue) ?? []))
    const totalPayments = data?.payments.reduce((sum, item) => sum + item.amount, 0) ?? 0

    return (
        <Screen refreshing={report.isRefetching && !report.isPlaceholderData} onRefresh={() => report.refetch()}>
            <Header title="Fiscal" subtitle="Fechamento mensal das vendas." />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <MonthButton icon="chevron-left" label="Mês anterior" onPress={() => setMonth(value => shiftMonth(value, -1))} />
                <AppText variant="heading" style={{ flex: 1, textAlign: "center" }} aria-live="polite">
                    {formatMonth(month)}
                </AppText>
                <MonthButton icon="chevron-right" label="Próximo mês" disabled={isCurrent} onPress={() => setMonth(value => shiftMonth(value, 1))} />
            </View>
            {report.isLoading ? <Loading /> : report.error ? (
                <ErrorState message={report.error.message} onRetry={() => report.refetch()} />
            ) : data && current ? (
                <View style={{ gap: 12, opacity: report.isPlaceholderData ? 0.6 : 1 }}>
                    <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                        <StatCard title="Receita líquida" value={formatCurrency(current.netRevenue)} highlight />
                        <StatCard title="Vendas" value={String(current.salesCount)} description={`Ticket médio ${formatCurrency(data.averageTicket)}`} />
                    </View>
                    <Card outlined style={{ gap: 10 }}>
                        <AppText variant="heading">Resumo do mês</AppText>
                        <Row label="Receita bruta" value={formatCurrency(current.grossRevenue)} />
                        <Row label="Descontos" value={`- ${formatCurrency(current.discounts)}`} />
                        <Row label="Vendas concluídas" value={formatCurrency(current.salesTotal)} />
                        <Row label={`Devoluções (${current.returnsCount})`} value={`- ${formatCurrency(current.returns)}`} valueColor={current.returns > 0 ? colors.danger : undefined} />
                        <Divider />
                        <Row label="Receita líquida" value={formatCurrency(current.netRevenue)} strong valueColor={colors.textHead} />
                        <Row label={`Canceladas (${current.cancelledCount})`} value={formatCurrency(current.cancelledTotal)} />
                    </Card>
                    <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                        <StatCard title="No ano" value={formatCurrency(data.yearToDate)} />
                        <StatCard title="Últimos 12 meses" value={formatCurrency(data.last12Months)} />
                    </View>
                    <Card outlined style={{ gap: 10 }}>
                        <AppText variant="heading">Receita líquida por mês</AppText>
                        {data.months.map(item => (
                            <View key={item.month} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                                <AppText variant="small" muted style={{ width: 52, textTransform: "capitalize" }}>{formatShortMonth(item.month)}</AppText>
                                <View style={{ flex: 1 }}>
                                    <Bar ratio={peak > 0 ? Math.max(0, item.netRevenue) / peak : 0} color={item.month === month ? colors.textHead : colors.subText} />
                                </View>
                                <AppText variant="small" style={{ minWidth: 92, textAlign: "right" }}>{formatCurrency(item.netRevenue)}</AppText>
                            </View>
                        ))}
                    </Card>
                    <Card outlined style={{ gap: 12 }}>
                        <AppText variant="heading">Recebido por forma de pagamento</AppText>
                        {data.payments.length === 0 ? <AppText variant="caption" muted>Nenhuma venda concluída no mês.</AppText> : data.payments.map(item => (
                            <View key={item.method} style={{ gap: 6 }}>
                                <Row label={`${paymentMethodLabels[item.method]} · ${item.count}`} value={formatCurrency(item.amount)} />
                                <Bar ratio={totalPayments > 0 ? item.amount / totalPayments : 0} />
                            </View>
                        ))}
                        {data.refunds.length > 0 && (
                            <>
                                <Divider />
                                <AppText variant="caption" muted>Devolvido</AppText>
                                {data.refunds.map(item => (
                                    <Row key={item.method} label={`${paymentMethodLabels[item.method]} · ${item.count}`} value={`- ${formatCurrency(item.amount)}`} valueColor={colors.danger} />
                                ))}
                            </>
                        )}
                    </Card>
                    <AppText variant="small" muted>
                        A exportação em CSV para a contabilidade fica no painel web, em Fiscal.
                    </AppText>
                </View>
            ) : null}
        </Screen>
    )
}