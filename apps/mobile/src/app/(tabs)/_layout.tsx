import { Tabs } from "expo-router"
import { Feather } from "@expo/vector-icons"
import { colors, fonts } from "@/lib/theme"

type IconName = keyof typeof Feather.glyphMap

function icon(name: IconName) {
    return function TabIcon({ color, size }: { color: string, size: number }) {
        return <Feather name={name} size={size - 2} color={color} />
    }
}

export default function TabsLayout() {
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                sceneStyle: { backgroundColor: colors.background },
                tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.foreground, borderTopWidth: 2 },
                tabBarActiveTintColor: colors.textHead,
                tabBarInactiveTintColor: colors.subText,
                tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
            }}
        >
            <Tabs.Screen name="dashboard" options={{ title: "Painel", tabBarIcon: icon("grid") }} />
            <Tabs.Screen name="sales" options={{ title: "Vendas", tabBarIcon: icon("trending-up") }} />
            <Tabs.Screen name="orders" options={{ title: "Pedidos", tabBarIcon: icon("list") }} />
            <Tabs.Screen name="tax" options={{ title: "Fiscal", tabBarIcon: icon("file-text") }} />
            <Tabs.Screen name="settings" options={{ title: "Ajustes", tabBarIcon: icon("settings") }} />
        </Tabs>
    )
}