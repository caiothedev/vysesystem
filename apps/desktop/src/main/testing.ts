import type { Store } from "./store"

// Store em memória: guarda o JSON, como o arquivo faria, para um teste poder "reabrir" o app com os mesmos dados
export function memoryStore() {
    const files = new Map<string, string>()
    const store: Store & { failWrites: boolean } = {
        failWrites: false,
        read<T>(name: string) {
            const text = files.get(name)
            return text === undefined ? null : JSON.parse(text) as T
        },
        write(name, value) {
            if (store.failWrites) throw new Error("disco cheio")
            files.set(name, JSON.stringify(value))
        },
        remove: name => void files.delete(name),
    }
    return store
}
