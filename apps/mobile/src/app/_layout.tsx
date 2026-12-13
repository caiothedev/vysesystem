import "@/lib/api"
import { useEffect } from "react"
import { View } from "react-native"
import { useNetInfo } from "@react-native-community/netinfo"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import * as SplashScreen from "expo-splash-screen"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Geologica_400Regular, Geologica_500Medium, Geologica_600SemiBold, useFonts } from "@expo-google-fonts/geologica"
import { AuthProvider, useAuth } from "@/lib/auth"
import { colors } from "@/lib/theme"
import { AppText, ErrorState, Loading } from "@/components/ui"

SplashScreen.preventAutoHideAsync().catch(() => {})

const queryClient = new QueryClient({
    defaultOptions: {
        queries: { staleTime: 30_000, retry: 1 },
    },
})

const screenOptions = {
    headerShown: false,
    contentStyle: { backgroundColor: colors.background },
}

// Mostra o login ou as abas conforme a sessão (rotas protegidas do expo-router)
function RootNavigator() {
    const { user, isLoading, bootError, retryBoot } = useAuth()
    const netInfo = useNetInfo()

    if (isLoading) return <View style={{ flex: 1, backgroundColor: colors.background }}><Loading /></View>
    if (bootError) return <View style={{ flex: 1, backgroundColor: colors.background }}><ErrorState message={bootError} onRetry={retryBoot} /></View>

    return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
            {netInfo.isConnected === false ? (
                <View style={{ padding: 10, backgroundColor: colors.danger }}>
                    <AppText variant="caption" style={{ textAlign: "center", color: colors.text }}>Sem conexão. Os dados podem não estar atualizados.</AppText>
                </View>
            ) : null}
            <Stack screenOptions={screenOptions}>
                <Stack.Protected guard={user !== null}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen
                        name="orders/[id]"
                        options={{
                            headerShown: true,
                            title: "Venda",
                            headerStyle: { backgroundColor: colors.background },
                            headerTintColor: colors.text,
                            headerTitleStyle: { fontFamily: "Geologica_500Medium" },
                            headerShadowVisible: false,
                        }}
                    />
                </Stack.Protected>
                <Stack.Protected guard={user === null}>
                    <Stack.Screen name="login" />
                </Stack.Protected>
            </Stack>
        </View>
    )
}

export default function RootLayout() {
    const [fontsLoaded, fontError] = useFonts({ Geologica_400Regular, Geologica_500Medium, Geologica_600SemiBold })
    const ready = fontsLoaded || fontError !== null

    useEffect(() => {
        if (ready) SplashScreen.hideAsync().catch(() => {})
    }, [ready])

    if (!ready) return null

    return (
        <SafeAreaProvider>
            <QueryClientProvider client={queryClient}>
                <AuthProvider>
                    <RootNavigator />
                    <StatusBar style="light" />
                </AuthProvider>
            </QueryClientProvider>
        </SafeAreaProvider>
    )
}