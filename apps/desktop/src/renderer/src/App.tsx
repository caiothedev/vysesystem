import { useQuery } from "@tanstack/react-query"
import { getMe } from "@vysesystem/api-client"
import Login from "./screens/Login"
import Checkout from "./screens/Checkout"
import { meQueryKey } from "./queries"
import { useOffline } from "./use-offline"

export default function App() {
    const offline = useOffline()
    // 401 (sem sessão ou sessão revogada) cai no erro e mostra o login.
    // Sem conexão, o processo principal responde com o último usuário que entrou neste computador
    const { data: user, isPending } = useQuery({ queryKey: meQueryKey, queryFn: getMe, retry: false })

    if (isPending) {
        return <div className="flex h-full items-center justify-center text-sub-text">Carregando...</div>
    }

    return (
        <div className="flex h-full flex-col">
            {!offline.online && (
                <div role="alert" className="border-b-2 border-foreground bg-second-background px-4 py-2 text-center text-sm text-yellow-500">
                    {user
                        ? "Sem conexão com o servidor. Pode continuar vendendo: as vendas ficam guardadas neste computador e são enviadas quando ela voltar."
                        : "Sem conexão com o servidor. É preciso conexão para entrar."}
                </div>
            )}
            <div className="min-h-0 flex-1">{user ? <Checkout user={user} offline={offline} /> : <Login />}</div>
        </div>
    )
}
