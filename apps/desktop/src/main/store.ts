import { app, safeStorage } from "electron"
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export type Store = {
    read: <T>(name: string) => T | null
    // Lança se não conseguir gravar: quem chama não pode dizer que guardou
    write: (name: string, value: unknown) => void
    remove: (name: string) => void
}

const filePath = (name: string) => join(app.getPath("userData"), `${name}.bin`)

const REENCRYPT_DELAY_MS = 15_000

// No Windows, a chave do safeStorage fica no arquivo "Local State", que o Chromium só grava uns 10 segundos depois da
// primeira abertura do app. Se a energia cair antes, a chave se perde, e o que foi criptografado com ela também
function isKeySaved() {
    if (process.platform !== "win32") return true
    try {
        const state = JSON.parse(readFileSync(join(app.getPath("userData"), "Local State"), "utf8")) as { os_crypt?: { encrypted_key?: string } }
        return Boolean(state.os_crypt?.encrypted_key)
    } catch {
        return false
    }
}

const reencryptTimers = new Map<string, NodeJS.Timeout>()

function reencryptLater(name: string, value: unknown) {
    clearTimeout(reencryptTimers.get(name))
    reencryptTimers.set(name, setTimeout(() => {
        try {
            fileStore.write(name, value)
        } catch (error) {
            console.error(`[OFFLINE] Não foi possível criptografar ${name}`, error)
        }
    }, REENCRYPT_DELAY_MS))
}

// Arquivos do modo offline na pasta do usuário, criptografados pelo sistema quando ele oferece isso.
// Sem criptografia (Linux sem chaveiro) ou antes de a chave estar no disco, são gravados em texto: perder uma venda é pior
export const fileStore: Store = {
    read<T>(name: string) {
        const path = filePath(name)
        if (!existsSync(path)) return null
        try {
            const bytes = readFileSync(path)
            const text = bytes[0] === "{".charCodeAt(0) ? bytes.toString("utf8") : safeStorage.decryptString(bytes)
            const value = JSON.parse(text) as T
            // Em texto: o app fechou antes de criptografar
            if (bytes[0] === "{".charCodeAt(0) && safeStorage.isEncryptionAvailable()) reencryptLater(name, value)
            return value
        } catch (error) {
            // Não apaga: pode haver vendas ali que alguém ainda consiga recuperar
            console.error(`[OFFLINE] Arquivo ${name} ilegível`, error)
            renameSync(path, `${path}.${Date.now()}.corrompido`)
            return null
        }
    },

    // Grava ao lado e renomeia: uma queda de energia no meio não estraga o arquivo que já existia
    write(name, value) {
        const path = filePath(name)
        const text = JSON.stringify(value)
        const canEncrypt = safeStorage.isEncryptionAvailable()
        const encrypt = canEncrypt && isKeySaved()
        writeFileSync(`${path}.tmp`, encrypt ? safeStorage.encryptString(text) : text, { flush: true })
        renameSync(`${path}.tmp`, path)

        // Ficou em texto só porque a chave ainda não está no disco: regrava daqui a pouco, já criptografado
        clearTimeout(reencryptTimers.get(name))
        reencryptTimers.delete(name)
        if (canEncrypt && !encrypt) reencryptLater(name, value)
    },

    remove(name) {
        clearTimeout(reencryptTimers.get(name))
        reencryptTimers.delete(name)
        rmSync(filePath(name), { force: true })
    },
}
