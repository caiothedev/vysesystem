import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { getMe } from "@vysesystem/api-client"
import Login from "./screens/Login"
import Checkout from "./screens/Checkout"
import { meQueryKey } from "./queries"

export default function App() {
    const [online, setOnline] = useState(navigator.onLine)
    useEffect(() => {
        const update = () => setOnline(navigator.onLine)
        window.addEventListener("online", update)
        window.addEventListener("offline", update)
        return () => {
            window.removeEventListener("online", update)
            window.removeEventListener("offline", update)
        }
    }, [])
    // 401 (sem sessão ou sessão revogada) cai no erro e mostra o login
    const { data: user, isPending } = useQuery({ queryKey: meQueryKey, queryFn: getMe, retry: false })

    if (isPending) {
        return <div className="flex h-full items-center justify-center text-sub-text">Carregando...</div>
    }

    return (
        <div className="flex h-full flex-col">
            {!online ? <div role="alert" className="bg-red-500 px-4 py-2 text-center text-sm text-white">Sem conexão. Reconecte-se antes de concluir uma venda.</div> : null}
            <div className="min-h-0 flex-1">{user ? <Checkout user={user} /> : <Login />}</div>
        </div>
    )
}