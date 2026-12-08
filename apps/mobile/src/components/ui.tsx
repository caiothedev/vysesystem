import { forwardRef } from "react"
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    type PressableProps,
    type StyleProp,
    type TextInputProps,
    type TextProps,
    type ViewStyle,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Feather } from "@expo/vector-icons"
import { colors, fonts, radius, spacing } from "@/lib/theme"

// Componentes base do app, com as receitas do DESIGN.md adaptadas ao React Native

type Variant = "display" | "title" | "heading" | "body" | "caption" | "small"

const variantStyles: Record<Variant, object> = {
    display: { fontSize: 34, fontFamily: fonts.medium, lineHeight: 38 },
    title: { fontSize: 24, fontFamily: fonts.semibold, lineHeight: 28 },
    heading: { fontSize: 18, fontFamily: fonts.medium, lineHeight: 22 },
    body: { fontSize: 16, fontFamily: fonts.regular, lineHeight: 22 },
    caption: { fontSize: 14, fontFamily: fonts.regular, lineHeight: 19 },
    small: { fontSize: 13, fontFamily: fonts.regular, lineHeight: 17 },
}

export function AppText({ variant = "body", muted, accent, style, ...props }: TextProps & { variant?: Variant, muted?: boolean, accent?: boolean }) {
    return (
        <Text
            {...props}
            style={[{ color: accent ? colors.textHead : muted ? colors.subText : colors.text }, variantStyles[variant], style]}
        />
    )
}

interface ScreenProps {
    children: React.ReactNode
    // Puxar para atualizar
    refreshing?: boolean
    onRefresh?: () => void
    scroll?: boolean
    contentStyle?: StyleProp<ViewStyle>
}

export function Screen({ children, refreshing = false, onRefresh, scroll = true, contentStyle }: ScreenProps) {
    return (
        <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
            {scroll ? (
                <ScrollView
                    contentContainerStyle={[styles.content, contentStyle]}
                    refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textHead} colors={[colors.textHead]} /> : undefined}
                >
                    {children}
                </ScrollView>
            ) : (
                <View style={[styles.content, { flex: 1 }, contentStyle]}>{children}</View>
            )}
        </SafeAreaView>
    )
}

// Padrão de cabeçalho: título + descrição em --sub-text
export function Header({ title, subtitle, right }: { title: string, subtitle?: string, right?: React.ReactNode }) {
    return (
        <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="display">{title}</AppText>
                {subtitle ? <AppText muted variant="heading" style={{ fontFamily: fonts.regular }}>{subtitle}</AppText> : null}
            </View>
            {right}
        </View>
    )
}

export function Card({ children, style, outlined = false }: { children: React.ReactNode, style?: StyleProp<ViewStyle>, outlined?: boolean }) {
    return <View style={[outlined ? styles.outlined : styles.card, style]}>{children}</View>
}

// KPI (StatCard do web)
export function StatCard({ title, value, description, highlight = false, style }: { title: string, value: string, description?: string, highlight?: boolean, style?: StyleProp<ViewStyle> }) {
    return (
        <Card style={[{ flex: 1, minWidth: 140, gap: 4 }, style]}>
            <AppText variant="caption" muted>{title}</AppText>
            <AppText variant="title" accent={highlight}>{value}</AppText>
            {description ? <AppText variant="caption" muted>{description}</AppText> : null}
        </Card>
    )
}

export function Row({ label, value, strong = false, valueColor }: { label: string, value: string, strong?: boolean, valueColor?: string }) {
    return (
        <View style={styles.row}>
            <AppText variant={strong ? "heading" : "caption"} muted={!strong} style={{ flexShrink: 1 }}>{label}</AppText>
            <AppText variant={strong ? "heading" : "caption"} style={[{ textAlign: "right", flexShrink: 1 }, valueColor ? { color: valueColor } : null]}>{value}</AppText>
        </View>
    )
}

export function Divider() {
    return <View style={styles.divider} />
}

type ButtonVariant = "primary" | "accent" | "ghost" | "danger"

export function Button({ title, variant = "primary", loading = false, disabled, icon, style, ...props }: PressableProps & { title: string, variant?: ButtonVariant, loading?: boolean, icon?: keyof typeof Feather.glyphMap, style?: StyleProp<ViewStyle> }) {
    const isDisabled = disabled || loading
    const textColor = isDisabled ? colors.subText : variant === "accent" ? colors.background : variant === "danger" ? colors.danger : colors.text
    return (
        <Pressable
            {...props}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: isDisabled, busy: loading }}
            style={({ pressed }) => [
                styles.button,
                variant === "primary" && { backgroundColor: pressed ? colors.middleground : colors.foreground },
                variant === "accent" && { backgroundColor: colors.textHead, opacity: pressed ? 0.85 : isDisabled ? 0.5 : 1 },
                (variant === "ghost" || variant === "danger") && { backgroundColor: pressed ? colors.foreground : "transparent" },
                style,
            ]}
        >
            {loading ? <ActivityIndicator size="small" color={textColor} /> : icon ? <Feather name={icon} size={18} color={textColor} /> : null}
            <Text style={[variantStyles.body, { color: textColor, fontFamily: fonts.medium }]}>{title}</Text>
        </Pressable>
    )
}

// Campo transparente com borda (fieldClass do web): a borda sobe para --middleground no foco
export const Field = forwardRef<TextInput, TextInputProps & { label: string, error?: string | null }>(function Field({ label, error, style, onFocus, onBlur, ...props }, ref) {
    return (
        <View style={{ gap: 6 }}>
            <AppText variant="caption" muted>{label}</AppText>
            <TextInput
                ref={ref}
                placeholderTextColor={colors.subText}
                selectionColor={colors.textHead}
                {...props}
                accessibilityLabel={label}
                onFocus={onFocus}
                onBlur={onBlur}
                style={[styles.field, error ? { borderColor: colors.danger } : null, style]}
            />
            {error ? <AppText variant="small" style={{ color: colors.danger }} accessibilityRole="alert">{error}</AppText> : null}
        </View>
    )
})

// Filtro segmentado (ex.: período em Vendas)
export function Segmented<T extends string>({ options, value, onChange }: { options: { label: string, value: T }[], value: T, onChange: (value: T) => void }) {
    return (
        <View style={styles.segmented}>
            {options.map(option => {
                const selected = option.value === value
                return (
                    <Pressable
                        key={option.value}
                        onPress={() => onChange(option.value)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[styles.segment, selected ? { backgroundColor: colors.middleground, borderColor: colors.middleground } : null]}
                    >
                        <AppText variant="caption" style={{ fontFamily: fonts.medium }}>{option.label}</AppText>
                    </Pressable>
                )
            })}
        </View>
    )
}

export function Loading({ label = "Carregando" }: { label?: string }) {
    return (
        <View style={styles.center} accessibilityLabel={label}>
            <ActivityIndicator size="large" color={colors.textHead} />
        </View>
    )
}

export function ErrorState({ message, onRetry }: { message: string, onRetry?: () => void }) {
    return (
        <View style={[styles.center, { gap: 12 }]}>
            <Feather name="alert-circle" size={28} color={colors.danger} />
            <AppText style={{ color: colors.danger, textAlign: "center" }} accessibilityRole="alert">{message}</AppText>
            {onRetry ? <Button title="Tentar de novo" onPress={onRetry} /> : null}
        </View>
    )
}

export function EmptyState({ message }: { message: string }) {
    return (
        <View style={[styles.center, { paddingVertical: 32 }]}>
            <AppText muted style={{ textAlign: "center" }}>{message}</AppText>
        </View>
    )
}

// Ícone em destaque: círculo --foreground com traço lilás
export function IconBadge({ name }: { name: keyof typeof Feather.glyphMap }) {
    return (
        <View style={styles.iconBadge}>
            <Feather name={name} size={20} color={colors.textHead} />
        </View>
    )
}

export function StatusDot({ color }: { color: string }) {
    return <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
}

// Barra de proporção simples (participação de cada forma de pagamento, meses do fiscal)
export function Bar({ ratio, color = colors.textHead }: { ratio: number, color?: string }) {
    return (
        <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, backgroundColor: color }]} />
        </View>
    )
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.screen, gap: spacing.gap, paddingBottom: 32 },
    header: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingBottom: 4 },
    card: { backgroundColor: colors.foreground, padding: 16, borderRadius: radius.control },
    outlined: { borderWidth: 2, borderColor: colors.foreground, padding: 16, borderRadius: radius.control },
    row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
    divider: { height: 2, backgroundColor: colors.foreground },
    button: {
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
        paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.control, minHeight: 48,
    },
    field: {
        borderWidth: 2, borderColor: colors.foreground, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 12,
        color: colors.text, fontFamily: fonts.regular, fontSize: 16, backgroundColor: "transparent",
    },
    segmented: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    segment: { borderWidth: 2, borderColor: colors.foreground, borderRadius: radius.control, paddingHorizontal: 15, paddingVertical: 6 },
    center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, minHeight: 200 },
    iconBadge: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.foreground, alignItems: "center", justifyContent: "center" },
    barTrack: { height: 8, borderRadius: 4, backgroundColor: colors.middleground, overflow: "hidden" },
    barFill: { height: 8, borderRadius: 4 },
})