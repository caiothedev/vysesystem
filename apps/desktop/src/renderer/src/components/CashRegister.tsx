import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { CashMovementType, CashRegisterDetails } from "@vysesystem/types"
import { addCashMovement, closeCashRegister, getCurrentCashRegister, openCashRegister } from "@vysesystem/api-client"
import { cashMovementSchema, closeCashRegisterSchema, openCashRegisterSchema } from "@vysesystem/schemas"
import { formatCurrency, formatDateTime, paymentMethodLabel, paymentMethods } from "@/format"
import { cashQueryKey } from "@/queries"

export const fieldClass = "w-full rounded-[15px] border-2 border-foreground bg-transparent px-3 py-2 outline-none transition-all duration-150 focus:border-middleground"
const primaryButton = "rounded-[15px] bg-foreground px-4 py-2 transition-all duration-150 enabled:cursor-pointer enabled:hover:bg-middleground disabled:text-sub-text"
const ghostButton = "rounded-[15px] bg-transparent px-4 py-2 transition-all duration-150 enabled:cursor-pointer enabled:hover:bg-foreground disabled:text-sub-text"
const toolbarButton = "rounded-[15px] border-2 border-foreground px-[15px] py-[5px] text-sm transition-all duration-150 hover:border-middleground cursor-pointer"

// Aceita vírgula ou ponto; vazio vira undefined
function parseMoney(text: string): number | undefined {
    const trimmed = text.trim()
    return trimmed === "" ? undefined : Number(trimmed.replace(",", "."))
}

export function useCurrentCashRegister() {
    return useQuery({ queryKey: cashQueryKey, queryFn: getCurrentCashRegister, refetchInterval: 60_000 })
}

function useCashMutation<TArgs, TResult>(mutationFn: (args: TArgs) => Promise<TResult>) {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: cashQueryKey }),
    })
}

interface ModalProps {
    title: string
    onClose: () => void
    locked?: boolean
    children: React.ReactNode
}

// Mesmo padrão do modal do web: overlay escurecido, painel arredondado, Esc e clique fora fecham
function Modal({ title, onClose, locked = false, children }: ModalProps) {
    useEffect(() => {
        function handleKey(event: KeyboardEvent) {
            if (event.key === "Escape" && !locked) onClose()
        }
        window.addEventListener("keydown", handleKey)
        return () => window.removeEventListener("keydown", handleKey)
    }, [locked, onClose])

    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/50" onClick={() => !locked && onClose()}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                onClick={e => e.stopPropagation()}
                className="flex w-full max-w-md flex-col gap-3 rounded-2xl bg-background p-6"
            >
                <h2 className="text-2xl font-semibold">{title}</h2>
                {children}
            </div>
        </div>
    )
}

function Field({ label, error, children }: { label: string, error?: string | null, children: React.ReactNode }) {
    return (
        <label className="flex flex-col gap-1">
            <span className="text-sm text-sub-text">{label}</span>
            {children}
            {error && <span role="alert" className="text-[13px] text-red-400">{error}</span>}
        </label>
    )
}

function Row({ label, value, strong = false }: { label: string, value: string, strong?: boolean }) {
    return (
        <div className={`flex justify-between gap-3 ${strong ? "text-lg font-semibold" : ""}`}>
            <span className={strong ? "" : "text-sub-text"}>{label}</span>
            <span>{value}</span>
        </div>
    )
}

function differenceText(difference: number) {
    if (difference === 0) return "Sem diferença"
    return `${difference > 0 ? "Sobra" : "Falta"} de ${formatCurrency(Math.abs(difference))}`
}

function differenceColor(difference: number) {
    return difference === 0 ? "text-green-500" : difference > 0 ? "text-yellow-500" : "text-red-400"
}

function OpenCashModal({ onClose }: { onClose: () => void }) {
    const open = useCashMutation(openCashRegister)
    const [amount, setAmount] = useState("")
    const [notes, setNotes] = useState("")
    const [error, setError] = useState<string | null>(null)

    async function submit(event: React.FormEvent) {
        event.preventDefault()
        if (open.isPending) return
        const parsed = openCashRegisterSchema.safeParse({ openingAmount: parseMoney(amount) ?? 0, notes })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Valor inválido")
        try {
            await open.mutateAsync(parsed.data)
            onClose()
        } catch (err) {
            setError((err as Error).message)
        }
    }

    return (
        <Modal title="Abrir caixa" onClose={onClose} locked={open.isPending}>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <Field label="Troco inicial na gaveta (R$)" error={error}>
                    <input value={amount} onChange={e => { setAmount(e.target.value); setError(null) }} inputMode="decimal" placeholder="0,00" autoFocus className={fieldClass} />
                </Field>
                <Field label="Observação (opcional)">
                    <input value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} className={fieldClass} />
                </Field>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={open.isPending} className={ghostButton}>Agora não</button>
                    <button type="submit" disabled={open.isPending} className={primaryButton}>{open.isPending ? "Abrindo" : "Abrir caixa"}</button>
                </div>
            </form>
        </Modal>
    )
}

function MovementModal({ register, type, onClose }: { register: CashRegisterDetails, type: CashMovementType, onClose: () => void }) {
    const movement = useCashMutation((data: { amount: number, reason: string }) => addCashMovement(register.id, { type, ...data }))
    const [amount, setAmount] = useState("")
    const [reason, setReason] = useState("")
    const [error, setError] = useState<string | null>(null)
    const isWithdrawal = type === "WITHDRAWAL"

    async function submit(event: React.FormEvent) {
        event.preventDefault()
        if (movement.isPending) return
        const parsed = cashMovementSchema.safeParse({ type, amount: parseMoney(amount) ?? NaN, reason })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Dados inválidos")
        if (isWithdrawal && parsed.data.amount > register.summary.expectedCash) {
            return setError(`A gaveta tem ${formatCurrency(register.summary.expectedCash)}`)
        }
        try {
            await movement.mutateAsync({ amount: parsed.data.amount, reason: parsed.data.reason })
            onClose()
        } catch (err) {
            setError((err as Error).message)
        }
    }

    return (
        <Modal title={isWithdrawal ? "Sangria" : "Suprimento"} onClose={onClose} locked={movement.isPending}>
            <p className="text-sm text-sub-text">
                {isWithdrawal ? "Retirada de dinheiro da gaveta." : "Entrada de dinheiro na gaveta."} Na gaveta agora: {formatCurrency(register.summary.expectedCash)}
            </p>
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <Field label="Valor (R$)" error={error}>
                    <input value={amount} onChange={e => { setAmount(e.target.value); setError(null) }} inputMode="decimal" placeholder="0,00" autoFocus className={fieldClass} />
                </Field>
                <Field label="Motivo">
                    <input value={reason} onChange={e => { setReason(e.target.value); setError(null) }} maxLength={200} className={fieldClass} />
                </Field>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={movement.isPending} className={ghostButton}>Cancelar</button>
                    <button type="submit" disabled={movement.isPending} className={primaryButton}>{movement.isPending ? "Salvando" : "Salvar"}</button>
                </div>
            </form>
        </Modal>
    )
}

function CloseCashModal({ register, pendingSales, onClose }: { register: CashRegisterDetails, pendingSales: number, onClose: () => void }) {
    const close = useCashMutation((data: { closingAmount: number, notes?: string }) => closeCashRegister(register.id, data))
    const [counted, setCounted] = useState("")
    const [notes, setNotes] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [result, setResult] = useState<CashRegisterDetails | null>(null)

    const shown = result ?? register
    const { summary } = shown
    const countedValue = parseMoney(counted)
    const preview = countedValue !== undefined && !Number.isNaN(countedValue)
        ? Math.round((countedValue - summary.expectedCash) * 100) / 100
        : null
    const otherMethods = paymentMethods.filter(method => method.value !== "MONEY" && summary.salesByPaymentMethod[method.value])

    async function submit(event: React.FormEvent) {
        event.preventDefault()
        if (close.isPending) return
        const parsed = closeCashRegisterSchema.safeParse({ closingAmount: countedValue ?? NaN, notes })
        if (!parsed.success) {
            return setError(countedValue === undefined ? "Informe o dinheiro contado na gaveta" : parsed.error.issues[0]?.message ?? "Valor inválido")
        }
        try {
            setResult(await close.mutateAsync(parsed.data))
        } catch (err) {
            setError((err as Error).message)
        }
    }

    return (
        <Modal title={result ? `Caixa #${result.number} fechado` : `Fechar caixa #${register.number}`} onClose={onClose} locked={close.isPending}>
            <p className="text-sm text-sub-text">
                Aberto por {shown.openedByName} em {formatDateTime(shown.openedAt)}
                {result?.closedAt && ` · fechado em ${formatDateTime(result.closedAt)}`}
            </p>
            {!result && pendingSales > 0 && (
                <p role="alert" className="text-sm text-yellow-500">
                    {pendingSales === 1 ? "Há 1 venda guardada neste computador que ainda não foi enviada" : `Há ${pendingSales} vendas guardadas neste computador que ainda não foram enviadas`}.
                    O dinheiro delas não está nestes totais: envie-as antes de fechar.
                </p>
            )}
            <div className="flex flex-col gap-2 rounded-[15px] bg-foreground p-4">
                <Row label="Abertura" value={formatCurrency(shown.openingAmount)} />
                <Row label="Vendas em dinheiro" value={`+ ${formatCurrency(summary.salesByPaymentMethod.MONEY ?? 0)}`} />
                <Row label="Suprimentos" value={`+ ${formatCurrency(summary.deposits)}`} />
                <Row label="Sangrias" value={`- ${formatCurrency(summary.withdrawals)}`} />
                {(summary.refundsByPaymentMethod.MONEY ?? 0) > 0 && (
                    <Row label="Reembolsos em dinheiro" value={`- ${formatCurrency(summary.refundsByPaymentMethod.MONEY ?? 0)}`} />
                )}
                <Row label="Esperado em dinheiro" value={formatCurrency(summary.expectedCash)} strong />
            </div>
            <div className="flex flex-col gap-1 text-sm">
                <span className="text-sub-text">{summary.salesCount} venda(s) · {formatCurrency(summary.salesTotal)} no total</span>
                {otherMethods.map(method => (
                    <Row key={method.value} label={paymentMethodLabel(method.value)} value={formatCurrency(summary.salesByPaymentMethod[method.value] ?? 0)} />
                ))}
                {summary.refundsCount > 0 && (
                    <span className="text-sub-text">{summary.refundsCount} devolução(ões) · {formatCurrency(summary.refundsTotal)} reembolsados</span>
                )}
            </div>
            {result ? (
                <>
                    <div className="flex flex-col gap-2 rounded-[15px] border-2 border-foreground p-4">
                        <Row label="Contado na gaveta" value={formatCurrency(result.closingAmount ?? 0)} />
                        <div className={`text-xl font-semibold ${differenceColor(result.difference ?? 0)}`}>{differenceText(result.difference ?? 0)}</div>
                    </div>
                    <div className="flex justify-end pt-3">
                        <button type="button" onClick={onClose} className={primaryButton} autoFocus>Concluir</button>
                    </div>
                </>
            ) : (
                <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                    <Field label="Dinheiro contado na gaveta (R$)" error={error}>
                        <input value={counted} onChange={e => { setCounted(e.target.value); setError(null) }} inputMode="decimal" placeholder="0,00" autoFocus className={fieldClass} />
                    </Field>
                    {preview !== null && <span className={`text-sm ${differenceColor(preview)}`}>{differenceText(preview)}</span>}
                    <Field label="Observação (opcional)">
                        <input value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} className={fieldClass} />
                    </Field>
                    <div className="flex justify-end gap-3 pt-3">
                        <button type="button" onClick={onClose} disabled={close.isPending} className={ghostButton}>Cancelar</button>
                        <button type="submit" disabled={close.isPending} className={primaryButton}>{close.isPending ? "Fechando" : "Fechar caixa"}</button>
                    </div>
                </form>
            )}
        </Modal>
    )
}

type Dialog = { kind: "open" } | { kind: "movement", type: CashMovementType } | { kind: "close", register: CashRegisterDetails }

// Barra do caixa do operador: situação, sangria, suprimento e fechamento. Ao entrar sem caixa aberto,
// oferece abrir um (uma vez por sessão do app), já que vendas fora de caixa não entram em nenhum fechamento
export default function CashRegisterBar({ online, pendingSales, onDialogClose }: { online: boolean, pendingSales: number, onDialogClose?: () => void }) {
    const { data: register, isLoading, error } = useCurrentCashRegister()
    const [dialog, setDialog] = useState<Dialog | null>(null)
    const offered = useRef(false)

    useEffect(() => {
        // Sem conexão não dá para abrir caixa
        if (isLoading || error || !online || offered.current) return
        offered.current = true
        if (!register) setDialog({ kind: "open" })
    }, [isLoading, error, online, register])

    function closeDialog() {
        setDialog(null)
        onDialogClose?.()
    }

    let content: React.ReactNode
    if (isLoading) {
        content = <span className="text-sub-text">Carregando caixa...</span>
    } else if (error) {
        content = <span className="text-red-400">Não foi possível carregar o caixa: {error.message}</span>
    } else if (register) {
        content = (
            <>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <span className="flex items-center gap-2 font-semibold">
                        <span className="size-3 rounded-full bg-green-500" aria-hidden />
                        Caixa #{register.number} aberto
                    </span>
                    <span className="text-sm text-sub-text">desde {formatDateTime(register.openedAt)}</span>
                    <span className="text-sm text-sub-text">{register.summary.salesCount} venda(s) · {formatCurrency(register.summary.salesTotal)}</span>
                    <span className="text-sm text-sub-text">Na gaveta: <span className="text-text-head">{formatCurrency(register.summary.expectedCash)}</span></span>
                </div>
                {!online && <span className="text-sm text-sub-text">Totais de antes da queda da conexão</span>}
                {online && <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={toolbarButton} onClick={() => setDialog({ kind: "movement", type: "WITHDRAWAL" })}>Sangria</button>
                    <button type="button" className={toolbarButton} onClick={() => setDialog({ kind: "movement", type: "DEPOSIT" })}>Suprimento</button>
                    <button type="button" className={`${toolbarButton} text-red-400`} onClick={() => setDialog({ kind: "close", register })}>Fechar caixa</button>
                </div>}
            </>
        )
    } else {
        content = (
            <>
                <div className="flex flex-col">
                    <span className="flex items-center gap-2 font-semibold">
                        <span className="size-3 rounded-full bg-red-500" aria-hidden />
                        Caixa fechado
                    </span>
                    <span className="text-sm text-sub-text">{online ? "As vendas registradas agora não entram em nenhum caixa." : "Para abrir o caixa é preciso conexão. As vendas guardadas entram no caixa que estiver aberto quando forem enviadas."}</span>
                </div>
                {online && <button
                    type="button"
                    onClick={() => setDialog({ kind: "open" })}
                    className="cursor-pointer rounded-[15px] bg-text-head px-[15px] py-[5px] font-semibold text-background transition-all duration-300 hover:brightness-90"
                >
                    Abrir caixa
                </button>}
            </>
        )
    }

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[15px] border-2 border-foreground px-4 py-3">
                {content}
            </div>
            {dialog?.kind === "open" && <OpenCashModal onClose={closeDialog} />}
            {dialog?.kind === "movement" && register && <MovementModal register={register} type={dialog.type} onClose={closeDialog} />}
            {dialog?.kind === "close" && (
                // Enquanto aberto, usa os totais mais recentes do mesmo caixa; depois de fechado, o modal mostra o resultado
                <CloseCashModal pendingSales={pendingSales} register={register?.id === dialog.register.id ? register : dialog.register} onClose={closeDialog} />
            )}
        </>
    )
}