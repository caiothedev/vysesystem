import { useEffect, useState } from "react"
import { Alert, Platform, Pressable, View } from "react-native"
import { Feather } from "@expo/vector-icons"
import Constants from "expo-constants"
import { API_URL } from "@/lib/api"
import { getSessions, revokeOtherSessions, revokeSession } from "@vysesystem/api-client"
import type { ActiveSession } from "@vysesystem/types"
import { useAuth } from "@/lib/auth"
import { roleLabels } from "@/lib/format"
import { colors, radius } from "@/lib/theme"
import { AppText, Button, Card, Header, Row, Screen } from "@/components/ui"

function confirm(title: string, message: string, onConfirm: () => void) {
    // Alert.alert com botões não funciona na web
    if (Platform.OS === "web") {
        if (window.confirm(`${title}\n\n${message}`)) onConfirm()
        return
    }
    Alert.alert(title, message, [
        { text: "Cancelar", style: "cancel" },
        { text: "Sair", style: "destructive", onPress: onConfirm },
    ])
}

export default function SettingsScreen() {
    const { user, signOut, selectCompany } = useAuth()
    const [switching, setSwitching] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [leaving, setLeaving] = useState(false)
    const [sessions, setSessions] = useState<ActiveSession[]>([])
    const [loadingSessions, setLoadingSessions] = useState(true)
    const [sessionError, setSessionError] = useState<string | null>(null)

    async function loadSessions() {
        setLoadingSessions(true)
        setSessionError(null)
        try {
            setSessions(await getSessions())
        } catch (err) {
            setSessionError(err instanceof Error ? err.message : "Não foi possível carregar os dispositivos")
        } finally {
            setLoadingSessions(false)
        }
    }

    useEffect(() => { void loadSessions() }, [])

    if (!user) return null

    async function changeCompany(companyId: string) {
        if (companyId === user?.activeCompanyId || switching) return
        setSwitching(companyId)
        setError(null)
        try {
            await selectCompany(companyId)
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível trocar de empresa")
        } finally {
            setSwitching(null)
        }
    }

    return (
        <Screen>
            <Header title="Ajustes" subtitle="Sua conta e a empresa ativa." />
            <Card outlined style={{ gap: 10 }}>
                <AppText variant="heading">{user.name}</AppText>
                <Row label="Usuário" value={user.username} />
                <Row label="E-mail" value={user.email} />
                <Row label="Função" value={user.activeRole ? roleLabels[user.activeRole] : "Sem empresa"} />
            </Card>
            <View style={{ gap: 8 }}>
                <AppText variant="heading">Empresa</AppText>
                {user.companies.length === 0 ? (
                    <AppText variant="caption" muted>Você ainda não faz parte de nenhuma empresa.</AppText>
                ) : user.companies.map(company => {
                    const active = company.id === user.activeCompanyId
                    return (
                        <Pressable
                            key={company.id}
                            onPress={() => changeCompany(company.id)}
                            disabled={active || switching !== null}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: active, disabled: switching !== null }}
                            style={({ pressed }) => ({
                                flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.control, borderWidth: 2,
                                borderColor: active ? colors.middleground : colors.foreground,
                                backgroundColor: active ? colors.middleground : pressed ? colors.foreground : "transparent",
                            })}
                        >
                            <View style={{ flex: 1, gap: 2 }}>
                                <AppText numberOfLines={1}>{company.name}</AppText>
                                {company.cnpj ? <AppText variant="small" style={{ color: active ? colors.text : colors.subText }}>{company.cnpj}</AppText> : null}
                            </View>
                            {switching === company.id ? (
                                <AppText variant="small">Trocando</AppText>
                            ) : active ? (
                                <Feather name="check" size={20} color={colors.textHead} />
                            ) : null}
                        </Pressable>
                    )
                })}
                {error && <AppText variant="small" role="alert" style={{ color: colors.danger }}>{error}</AppText>}
            </View>
            <View style={{ gap: 8 }}>
                <AppText variant="heading">Dispositivos</AppText>
                {sessionError ? <AppText variant="small" role="alert" style={{ color: colors.danger }}>{sessionError}</AppText> : null}
                {loadingSessions ? <AppText variant="caption" muted>Carregando dispositivos...</AppText> : null}
                {!loadingSessions && sessions.map(session => (
                    <Card key={session.id} outlined style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                        <View style={{ flex: 1 }}>
                            <AppText>{session.deviceName} · {session.platform}</AppText>
                            <AppText variant="small" muted>{session.current ? "Sessão atual" : "Outra sessão ativa"}</AppText>
                        </View>
                        {!session.current ? (
                            <Pressable
                                accessibilityRole="button"
                                onPress={async () => {
                                    try {
                                        await revokeSession(session.id)
                                        await loadSessions()
                                    } catch (err) {
                                        setSessionError(err instanceof Error ? err.message : "Não foi possível encerrar a sessão")
                                    }
                                }}
                                style={{ padding: 10 }}
                            >
                                <Feather name="x" size={20} color={colors.danger} />
                            </Pressable>
                        ) : null}
                    </Card>
                ))}
                {sessions.some(session => !session.current) ? (
                    <Button
                        title="Encerrar outras sessões"
                        variant="ghost"
                        onPress={async () => {
                            try {
                                await revokeOtherSessions()
                                await loadSessions()
                            } catch (err) {
                                setSessionError(err instanceof Error ? err.message : "Não foi possível encerrar as outras sessões")
                            }
                        }}
                    />
                ) : null}
            </View>
            <Card outlined style={{ gap: 10 }}>
                <AppText variant="heading">Sobre</AppText>
                <Row label="Versão do app" value={Constants.expoConfig?.version ?? "-"} />
                <AppText variant="caption" muted>Servidor</AppText>
                <AppText variant="small" selectable>{API_URL || "mesmo endereço do app"}</AppText>
            </Card>
            <Button
                title={leaving ? "Saindo" : "Sair da conta"}
                variant="danger"
                icon="log-out"
                loading={leaving}
                onPress={() => confirm("Sair da conta", "Você vai precisar entrar de novo para ver os dados da empresa.", async () => {
                    setLeaving(true)
                    await signOut()
                })}
            />
        </Screen>
    )
}