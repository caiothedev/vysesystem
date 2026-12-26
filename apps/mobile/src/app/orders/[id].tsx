import { useState } from "react"
import { Linking, View } from "react-native"
import { Stack } from "expo-router"
import { useLocalSearchParams } from "expo-router/build/hooks"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Invoice, InvoiceStatus, Sale } from "@vysesystem/types"
import { emitInvoice, getSale, syncInvoice } from "@vysesystem/api-client"
import { formatQuantity } from "@vysesystem/schemas"
import { useAuth } from "@/lib/auth"
import { formatCurrency, formatDateTime, paymentMethodLabels, saleStatusLabels } from "@/lib/format"
import { canEmitInvoice } from "@/lib/permissions"
import { colors } from "@/lib/theme"
import { AppText, Button, Card, Divider, ErrorState, Loading, Row, Screen, StatusDot } from "@/components/ui"
import { statusColors } from "@/components/SaleRow"

const invoiceLabels: Record<InvoiceStatus, string> = {
    PROCESSING: "Em processamento",
    AUTHORIZED: "Autorizada",
    REJECTED: "Rejeitada",
    CANCELLED: "Cancelada",
}

const invoiceColors: Record<InvoiceStatus, string> = {
    PROCESSING: colors.warning,
    AUTHORIZED: colors.success,
    REJECTED: colors.danger,
    CANCELLED: colors.subText,
}

// Chave de acesso em grupos de 4 dígitos, como no DANFE
function formatAccessKey(key: string) {
    return key.replace(/(\d{4})(?=\d)/g, "$1 ")
}

function InvoiceCard({ sale, canEmit }: { sale: Sale, canEmit: boolean }) {
    const queryClient = useQueryClient()
    const [feedback, setFeedback] = useState<{ text: string, error: boolean } | null>(null)
    const invoice = sale.invoice

    function done(result: Invoice) {
        queryClient.setQueryData<Sale>(["sales", "detail", sale.id], current => (current ? { ...current, invoice: result } : current))
        queryClient.invalidateQueries({ queryKey: ["sales", "list"] })
        if (result.status === "AUTHORIZED") setFeedback({ text: "NFC-e autorizada", error: false })
        else if (result.status === "REJECTED") setFeedback({ text: `NFC-e rejeitada: ${result.message ?? "sem motivo informado"}`, error: true })
        else if (result.status === "PROCESSING") setFeedback({ text: "A NFC-e ainda está em processamento", error: false })
        else setFeedback(null)
    }

    function failed(err: Error) {
        setFeedback({ text: err.message, error: true })
    }

    const emit = useMutation({ mutationFn: () => emitInvoice(sale.id), onSuccess: done, onError: failed })
    const sync = useMutation({ mutationFn: () => syncInvoice(sale.id), onSuccess: done, onError: failed })
    const busy = emit.isPending || sync.isPending

    const canIssue = sale.status === "COMPLETED" && sale.refundedTotal === 0
    const showEmit = canEmit && canIssue && (!invoice || invoice.status === "REJECTED")

    return (
        <Card outlined style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <AppText variant="heading">NFC-e</AppText>
                {invoice && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <StatusDot color={invoiceColors[invoice.status]} />
                        <AppText variant="caption">{invoiceLabels[invoice.status]}</AppText>
                    </View>
                )}
            </View>
            {invoice ? (
                <>
                    {invoice.environment === "HOMOLOGATION" && (
                        <AppText variant="small" style={{ color: colors.warning }}>Ambiente de homologação: sem valor fiscal.</AppText>
                    )}
                    {invoice.number != null && <Row label="Número / série" value={`${invoice.number} / ${invoice.series ?? 1}`} />}
                    {invoice.protocol && <Row label="Protocolo" value={invoice.protocol} />}
                    {invoice.authorizedAt && <Row label="Autorizada em" value={formatDateTime(invoice.authorizedAt)} />}
                    {invoice.cancelledAt && <Row label="Cancelada em" value={formatDateTime(invoice.cancelledAt)} />}
                    {invoice.accessKey && (
                        <View style={{ gap: 2 }}>
                            <AppText variant="caption" muted>Chave de acesso</AppText>
                            <AppText variant="small" selectable>{formatAccessKey(invoice.accessKey)}</AppText>
                        </View>
                    )}
                    {invoice.message && (
                        <AppText variant="small" role={invoice.status === "REJECTED" ? "alert" : undefined} style={{ color: invoiceColors[invoice.status] }}>
                            {invoice.message}
                        </AppText>
                    )}
                    {invoice.danfeUrl && (
                        <Button title="Abrir DANFE" variant="ghost" icon="external-link" onPress={() => Linking.openURL(invoice.danfeUrl!)} />
                    )}
                </>
            ) : (
                <AppText variant="caption" muted>
                    {canIssue ? "Esta venda ainda não tem nota fiscal." : "Só vendas concluídas e sem devolução podem ter NFC-e."}
                </AppText>
            )}
            {feedback && (
                <AppText variant="small" role={feedback.error ? "alert" : undefined} style={{ color: feedback.error ? colors.danger : colors.success }}>
                    {feedback.text}
                </AppText>
            )}
            {invoice?.status === "PROCESSING" && canEmit && (
                <Button title={sync.isPending ? "Consultando" : "Consultar situação"} icon="refresh-cw" loading={sync.isPending} disabled={busy} onPress={() => sync.mutate()} />
            )}
            {showEmit && (
                <Button
                    title={emit.isPending ? "Emitindo" : invoice?.status === "REJECTED" ? "Emitir novamente" : "Emitir NFC-e"}
                    variant="accent"
                    icon="file-text"
                    loading={emit.isPending}
                    disabled={busy}
                    onPress={() => emit.mutate()}
                />
            )}
            {invoice?.status === "AUTHORIZED" && (
                <AppText variant="small" muted>O cancelamento da nota é feito pelo gerente, no painel web.</AppText>
            )}
        </Card>
    )
}

// Detalhes de uma venda: itens, pagamentos, devoluções e a NFC-e
export default function SaleDetailsScreen() {
    const { id } = useLocalSearchParams<{ id: string }>()
    const { user } = useAuth()
    const sale = useQuery({ queryKey: ["sales", "detail", id], queryFn: () => getSale(id), enabled: Boolean(id) })
    const data = sale.data

    return (
        <Screen refreshing={sale.isRefetching} onRefresh={() => sale.refetch()}>
            <Stack.Screen options={{ title: data?.number ? `Pedido #${data.number}` : "Pedido" }} />
            {sale.isLoading ? <Loading /> : sale.error ? (
                <ErrorState message={sale.error.message} onRetry={() => sale.refetch()} />
            ) : data ? (
                <>
                    <Card outlined style={{ gap: 10 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <StatusDot color={statusColors[data.status]} />
                            <AppText variant="heading">{saleStatusLabels[data.status]}</AppText>
                        </View>
                        <Row label="Data" value={formatDateTime(data.createdAt)} />
                        <Row label="Cliente" value={data.customerName || "Cliente avulso"} />
                        <Row label="Vendedor" value={data.cashierName || "-"} />
                    </Card>
                    <Card outlined style={{ gap: 10 }}>
                        <AppText variant="heading">Itens</AppText>
                        {data.items.map((item, index) => (
                            <View key={item.id ?? `${item.productId}-${index}`} style={{ flexDirection: "row", gap: 10 }}>
                                <View style={{ flex: 1, gap: 2 }}>
                                    <AppText numberOfLines={2}>{item.productName}</AppText>
                                    <AppText variant="small" muted>
                                        {formatQuantity(item.quantity, item.unit)} × {formatCurrency(item.unitPrice)}
                                        {item.returnedQuantity ? ` · ${item.returnedQuantity} devolvido(s)` : ""}
                                    </AppText>
                                </View>
                                <AppText>{formatCurrency(item.total)}</AppText>
                            </View>
                        ))}
                        <Divider />
                        <Row label="Subtotal" value={formatCurrency(data.subtotal)} />
                        {data.discount ? <Row label="Desconto" value={`- ${formatCurrency(data.discount)}`} /> : null}
                        <Row label="Total" value={formatCurrency(data.total)} strong valueColor={colors.textHead} />
                    </Card>
                    <Card outlined style={{ gap: 10 }}>
                        <AppText variant="heading">Pagamento</AppText>
                        {(data.payments.length > 0 ? data.payments : [{ method: data.paymentMethod, amount: data.total }]).map((payment, index) => (
                            <Row key={`${payment.method}-${index}`} label={paymentMethodLabels[payment.method]} value={formatCurrency(payment.amount)} />
                        ))}
                        {data.change > 0 && <Row label="Troco" value={formatCurrency(data.change)} />}
                    </Card>
                    {data.returns.length > 0 && (
                        <Card outlined style={{ gap: 10 }}>
                            <AppText variant="heading">Devoluções</AppText>
                            {data.returns.map(item => (
                                <View key={item.id} style={{ gap: 2 }}>
                                    <Row label={formatDateTime(item.createdAt)} value={`- ${formatCurrency(item.amount)}`} valueColor={colors.danger} />
                                    <AppText variant="small" muted>
                                        {item.items.map(entry => `${formatQuantity(entry.quantity)}× ${entry.productName}`).join(", ")} · {paymentMethodLabels[item.refundMethod]} · {item.userName}
                                    </AppText>
                                    {item.reason ? <AppText variant="small" muted>Motivo: {item.reason}</AppText> : null}
                                </View>
                            ))}
                        </Card>
                    )}
                    <InvoiceCard sale={data} canEmit={canEmitInvoice(user?.activeRole)} />
                </>
            ) : null}
        </Screen>
    )
}