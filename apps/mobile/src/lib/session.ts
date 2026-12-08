import { Platform } from "react-native"
import * as SecureStore from "expo-secure-store"

// O token de sessão fica no armazenamento seguro do sistema (Keychain no iOS, Keystore no Android).
// No navegador (expo web, só para desenvolvimento) cai no localStorage
const KEY = "vyse.session-token"

let token: string | null = null

export async function loadToken(): Promise<string | null> {
    token = Platform.OS === "web"
        ? globalThis.localStorage?.getItem(KEY) ?? null
        : await SecureStore.getItemAsync(KEY)
    return token
}

export function getToken() {
    return token
}

export async function saveToken(value: string) {
    token = value
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, value)
    else await SecureStore.setItemAsync(KEY, value)
}

export async function clearToken() {
    token = null
    if (Platform.OS === "web") globalThis.localStorage?.removeItem(KEY)
    else await SecureStore.deleteItemAsync(KEY)
}