import { Pressable, View } from "react-native"
import { router } from "expo-router/build/imperative-api"
import type { Sale } from "@vysesystem/types"
import { formatCurrency, formatDateTime, paymentMethodLabels, saleStatusLabels } from "@/lib/format"
import { colors } from "@/lib/theme"
import { AppText } from "@/components/ui"

export const statusColors = {
    PENDING: colors.warning,
    COMPLETED: colors.success,
    CANCELLED: colors.danger,
} as const

// Linha de venda nas listas (Pedidos e últimas vendas do painel); abre os detalhes
export default function SaleRow({ sale }: { sale: Sale }) {
    return (
        <Pressable
            onPress={() => router.push({ pathname: "/orders/[id]", params: { id: sale.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Ver detalhes da venda ${sale.number ?? ""}`}
            style={({ pressed }) => ({
                flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 4,
                borderTopWidth: 2, borderTopColor: colors.foreground, backgroundColor: pressed ? colors.secondBackground : "transparent",
            })}
        >
            <AppText variant="caption" muted style={{ width: 44 }}>#{sale.number ?? "-"}</AppText>
            <View style={{ flex: 1, gap: 2 }}>
                <AppText numberOfLines={1}>{sale.customerName || "Cliente avulso"}</AppText>
                <AppText variant="small" muted numberOfLines={1}>
                    {formatDateTime(sale.createdAt)} · {paymentMethodLabels[sale.paymentMethod]}
                    {sale.invoice?.status === "AUTHORIZED" ? " · NFC-e" : ""}
                </AppText>
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
                <AppText style={{ fontVariant: ["tabular-nums"] }}>{formatCurrency(sale.total)}</AppText>
                <AppText variant="small" style={{ color: statusColors[sale.status] }}>{saleStatusLabels[sale.status]}</AppText>
            </View>
        </Pressable>
    )
}