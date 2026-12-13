import { useEffect, useState } from "react"
import type { ActiveSession } from "@vysesystem/types"
import { getSessions, revokeOtherSessions, revokeSession } from "@vysesystem/api-client"

function dateLabel(value: string) {
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value))
}

export default function DevicesMain() {
    const [sessions, setSessions] = useState<ActiveSession[]>([])
    const [loading, setLoading] = useState(true)
    const [working, setWorking] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function load() {
        setLoading(true)
        setError(null)
        try {
            setSessions(await getSessions())
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível carregar os dispositivos")
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { void load() }, [])

    async function remove(sessionId: string) {
        setWorking(true)
        setError(null)
        try {
            await revokeSession(sessionId)
            await load()
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível encerrar a sessão")
        } finally {
            setWorking(false)
        }
    }

    async function removeOthers() {
        setWorking(true)
        setError(null)
        try {
            await revokeOtherSessions()
            await load()
        } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível encerrar as outras sessões")
        } finally {
            setWorking(false)
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div>
                <h2 className="text-[var(--text)] text-[34px] font-medium">Dispositivos</h2>
                <span className="text-[var(--sub-text)] text-[18px]">Gerencie os dispositivos conectados à sua conta.</span>
            </div>
            {sessions.some(session => !session.current) ? (
                <button
                    type="button"
                    onClick={removeOthers}
                    disabled={working}
                    className="self-start rounded-[15px] border-2 border-[var(--foreground)] px-4 py-2 hover:border-[var(--middleground)] disabled:text-[var(--sub-text)]"
                >
                    Encerrar outras sessões
                </button>
            ) : null}
            {error ? <p role="alert" className="text-[13px] text-red-400">{error}</p> : null}
            {loading ? <p className="text-[var(--sub-text)]">Carregando dispositivos...</p> : null}
            {!loading && sessions.length === 0 ? <p className="text-[var(--sub-text)]">Nenhuma sessão ativa encontrada.</p> : null}
            <div className="grid gap-3">
                {sessions.map(session => (
                    <article key={session.id} className="flex items-center justify-between gap-4 rounded-[15px] border-2 border-[var(--foreground)] p-4">
                        <div className="min-w-0">
                            <p className="font-medium">{session.deviceName} · {session.platform}</p>
                            <p className="text-sm text-[var(--sub-text)]">
                                {session.current ? "Sessão atual" : `Último uso: ${dateLabel(session.lastUsedAt)}`}
                                {session.ipAddress ? ` · ${session.ipAddress}` : ""}
                            </p>
                        </div>
                        {!session.current ? (
                            <button type="button" onClick={() => remove(session.id)} disabled={working} className="rounded-[15px] px-3 py-2 text-red-400 hover:bg-[var(--foreground)] disabled:text-[var(--sub-text)]">
                                Encerrar
                            </button>
                        ) : null}
                    </article>
                ))}
            </div>
        </div>
    )
}