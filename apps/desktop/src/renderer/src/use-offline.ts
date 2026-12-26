import { useEffect, useState } from "react"
import type { OfflineState } from "../../shared/bridge"

const initialState: OfflineState = { online: true, sales: [], synced: [] }

// Conexão com o servidor e vendas guardadas neste computador, como o processo principal as vê
export function useOffline(): OfflineState {
    const [state, setState] = useState(initialState)

    useEffect(() => {
        let changed = false
        const unsubscribe = window.vyse.offline.onChange(next => {
            changed = true
            setState(next)
        })
        // Uma mudança que chegue antes da resposta é mais nova que ela
        void window.vyse.offline.getState().then(current => {
            if (!changed) setState(current)
        })
        return unsubscribe
    }, [])

    return state
}
