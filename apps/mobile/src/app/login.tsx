import { useRef, useState } from "react"
import { Image, KeyboardAvoidingView, Platform, TextInput, View } from "react-native"
import { loginSchema } from "@vysesystem/schemas"
import { useAuth } from "@/lib/auth"
import { API_URL } from "@/lib/api"
import { AppText, Button, Field, Screen } from "@/components/ui"

export default function LoginScreen() {
    const { signIn } = useAuth()
    const passwordRef = useRef<TextInput>(null)
    const [username, setUsername] = useState("")
    const [password, setPassword] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [submitting, setSubmitting] = useState(false)

    async function submit() {
        if (submitting) return
        const parsed = loginSchema.safeParse({ username, password })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Preencha usuário e senha")

        setSubmitting(true)
        setError(null)
        try {
            await signIn(parsed.data.username, parsed.data.password)
        } catch (err) {
            setError((err as Error).message)
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Screen contentStyle={{ flexGrow: 1, justifyContent: "center", gap: 24 }}>
                <View style={{ gap: 12 }}>
                    <Image source={require("../../assets/images/icon.png")} style={{ width: 56, height: 56, borderRadius: 14 }} accessibilityIgnoresInvertColors />
                    <AppText variant="display">Logar</AppText>
                    <AppText variant="heading" muted>Acompanhe as vendas, os pedidos e o fiscal da sua loja.</AppText>
                </View>
                <View style={{ gap: 15 }}>
                    <Field
                        label="Usuário"
                        value={username}
                        onChangeText={value => { setUsername(value); setError(null) }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        textContentType="username"
                        returnKeyType="next"
                        onSubmitEditing={() => passwordRef.current?.focus()}
                        placeholder="Digite seu nome de usuário"
                    />
                    <Field
                        ref={passwordRef}
                        label="Senha"
                        value={password}
                        onChangeText={value => { setPassword(value); setError(null) }}
                        secureTextEntry
                        autoComplete="password"
                        textContentType="password"
                        returnKeyType="go"
                        onSubmitEditing={submit}
                        placeholder="Digite sua senha"
                        error={error}
                    />
                    <Button title={submitting ? "Entrando" : "Entrar"} variant="accent" loading={submitting} onPress={submit} />
                </View>
                <AppText variant="small" muted style={{ textAlign: "center" }}>Servidor: {API_URL || "mesma origem"}</AppText>
            </Screen>
        </KeyboardAvoidingView>
    )
}