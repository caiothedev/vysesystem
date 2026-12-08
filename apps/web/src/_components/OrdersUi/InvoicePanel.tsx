"use client"

import { useEffect, useState } from "react"
import toast from "react-hot-toast"
import type { Invoice, InvoiceStatus, Sale } from "@vysesystem/types"
import { cancelInvoiceSchema } from "@/_lib/schemas"
import { formatDateTime } from "@/_lib/format"
import { useCan } from "@/_hooks/use-permission"
import { useCancelInvoice, useEmitInvoice, useSyncInvoice } from "@/_hooks/use-invoices"
import { fieldClass } from "@/_components/Modals/FormField"

const statusLabels: Record<InvoiceStatus, string> = {
    PROCESSING: "Em processamento",
    AUTHORIZED: "Autorizada",
    REJECTED: "Rejeitada",
    CANCELLED: "Cancelada",
}

const statusColors: Record<InvoiceStatus, string> = {
    PROCESSING: "text-yellow-500",
    AUTHORIZED: "text-green-500",
    REJECTED: "text-red-400",
    CANCELLED: "text-[var(--sub-text)]",
}

const actionButton = "bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer"
const linkButton = "bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast"

// Chave de acesso em grupos de 4 dígitos, como no DANFE
export function formatAccessKey(key: string) {
    return key.replace(/(\d{4})(?=\d)/g, "$1 ")
}

function Row({ label, value }: { label: string, value: React.ReactNode }) {
    return (
        <div className="flex flex-row justify-between gap-4 text-[14px]">
            <span className="text-[var(--sub-text)]">{label}</span>
            <span className="text-right break-all">{value}</span>
        </div>
    )
}

// NFC-e da venda: emitir, consultar uma nota em processamento, reemitir depois de rejeição e cancelar dentro do prazo
export default function InvoicePanel({ sale, onChange }: { sale: Sale, onChange?: (invoice: Invoice) => void }) {
    const canEmit = useCan("invoices.emit")
    const canCancel = useCan("invoices.cancel")
    const emit = useEmitInvoice()
    const sync = useSyncInvoice()
    const cancel = useCancelInvoice()

    // O resultado da última ação aparece na hora, antes de a venda ser recarregada
    const [latest, setLatest] = useState<Invoice | null>(null)
    const [cancelling, setCancelling] = useState(false)
    const [justification, setJustification] = useState("")
    const [cancelError, setCancelError] = useState<string | null>(null)

    useEffect(() => {
        setLatest(null)
        setCancelling(false)
        setJustification("")
        setCancelError(null)
    }, [sale.id])

    const invoice = latest?.saleId === sale.id ? latest : sale.invoice
    const busy = emit.isPending || sync.isPending || cancel.isPending
    const canIssue = sale.status === "COMPLETED" && sale.refundedTotal === 0
    const cancelDeadline = invoice?.cancellableUntil ? new Date(invoice.cancellableUntil) : null
    const withinDeadline = cancelDeadline !== null && cancelDeadline.getTime() > Date.now()

    async function run(action: () => Promise<Invoice>, success: (result: Invoice) => string | null) {
        try {
            const result = await action()
            setLatest(result)
            onChange?.(result)
            const message = success(result)
            if (result.status === "REJECTED") toast.error(`NFC-e rejeitada: ${result.message ?? "sem motivo informado"}`)
            else if (message) toast.success(message)
        } catch {
            // O erro já foi exibido
        }
    }

    function emitNow() {
        run(() => emit.mutateAsync(sale.id), result => result.status === "AUTHORIZED" ? "NFC-e autorizada" : null)
    }

    function syncNow() {
        run(() => sync.mutateAsync(sale.id), result => result.status === "PROCESSING" ? "A NFC-e ainda está em processamento" : result.status === "AUTHORIZED" ? "NFC-e autorizada" : null)
    }

    async function submitCancel(e: React.FormEvent) {
        e.preventDefault()
        const parsed = cancelInvoiceSchema.safeParse({ justification })
        if (!parsed.success) return setCancelError(parsed.error.issues[0]?.message ?? "Justificativa inválida")
        await run(() => cancel.mutateAsync({ saleId: sale.id, data: parsed.data }), () => "NFC-e cancelada")
        setCancelling(false)
    }

    if (!invoice && (!canIssue || !canEmit)) return null

    return (
        <div className="flex flex-col gap-2 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
            <div className="flex flex-row items-center justify-between gap-3">
                <h3 className="text-[18px] font-medium">NFC-e</h3>
                {invoice && <span className={`text-[14px] font-medium ${statusColors[invoice.status]}`}>{statusLabels[invoice.status]}</span>}
            </div>
            {!invoice && (
                <span className="text-[14px] text-[var(--sub-text)]">Esta venda ainda não tem nota fiscal.</span>
            )}
            {invoice && (
                <div className="flex flex-col gap-1">
                    {invoice.environment === "HOMOLOGATION" && (
                        <span className="text-[13px] text-yellow-500">Ambiente de homologação: nota sem valor fiscal</span>
                    )}
                    {invoice.number !== undefined && <Row label="Número / série" value={`${invoice.number} / ${invoice.series ?? "-"}`} />}
                    {invoice.accessKey && (
                        <div className="flex flex-col text-[14px]">
                            <span className="text-[var(--sub-text)]">Chave de acesso</span>
                            <span className="font-mono text-[13px] tracking-tight">{formatAccessKey(invoice.accessKey)}</span>
                        </div>
                    )}
                    {invoice.protocol && <Row label="Protocolo" value={invoice.protocol} />}
                    {invoice.authorizedAt && <Row label="Autorizada em" value={formatDateTime(invoice.authorizedAt)} />}
                    {invoice.cancelledAt && <Row label="Cancelada em" value={formatDateTime(invoice.cancelledAt)} />}
                    {invoice.cancelReason && <Row label="Justificativa" value={invoice.cancelReason} />}
                    {invoice.message && invoice.status !== "AUTHORIZED" && invoice.status !== "CANCELLED" && (
                        <span role={invoice.status === "REJECTED" ? "alert" : undefined} className={`text-[14px] ${statusColors[invoice.status]}`}>{invoice.message}</span>
                    )}
                    {invoice.status === "AUTHORIZED" && cancelDeadline && (
                        <span className="text-[13px] text-[var(--sub-text)]">
                            {withinDeadline ? `Pode ser cancelada até ${formatDateTime(cancelDeadline)}` : "Prazo de cancelamento encerrado"}
                        </span>
                    )}
                </div>
            )}
            {cancelling ? (
                <form onSubmit={submitCancel} className="flex flex-col gap-2" noValidate>
                    <label className="flex flex-col gap-1">
                        <span className="text-[14px] text-[var(--sub-text)]">Justificativa do cancelamento (mín. 15 caracteres)</span>
                        <input
                            value={justification}
                            onChange={(e) => { setJustification(e.target.value); setCancelError(null) }}
                            maxLength={255}
                            autoFocus
                            className={fieldClass}
                        />
                        {cancelError && <span role="alert" className="text-[13px] text-red-400">{cancelError}</span>}
                    </label>
                    <div className="flex flex-row justify-end gap-3">
                        <button type="button" onClick={() => setCancelling(false)} disabled={busy} className={linkButton}>Voltar</button>
                        <button type="submit" disabled={busy} className={`${actionButton} text-red-400`}>
                            {cancel.isPending ? "Cancelando" : "Cancelar NFC-e"}
                        </button>
                    </div>
                </form>
            ) : (
                <div className="flex flex-row flex-wrap justify-end gap-3 pt-1">
                    {invoice?.danfeUrl && <a href={invoice.danfeUrl} target="_blank" rel="noopener noreferrer" className={linkButton}>DANFE</a>}
                    {invoice?.xmlUrl && <a href={invoice.xmlUrl} target="_blank" rel="noopener noreferrer" className={linkButton}>XML</a>}
                    {invoice?.status === "AUTHORIZED" && canCancel && withinDeadline && (
                        <button type="button" onClick={() => setCancelling(true)} disabled={busy} className={`${linkButton} text-red-400 enabled:cursor-pointer`}>
                            Cancelar NFC-e
                        </button>
                    )}
                    {invoice?.status === "PROCESSING" && canEmit && (
                        <button type="button" onClick={syncNow} disabled={busy} className={actionButton}>
                            {sync.isPending ? "Consultando" : "Consultar situação"}
                        </button>
                    )}
                    {(!invoice || invoice.status === "REJECTED") && canIssue && canEmit && (
                        <button type="button" onClick={emitNow} disabled={busy} className={actionButton}>
                            {emit.isPending ? "Emitindo" : invoice ? "Emitir novamente" : "Emitir NFC-e"}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}