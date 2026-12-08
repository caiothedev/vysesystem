"use client"

import clsx from "clsx"
import type { PaymentMethod } from "@vysesystem/types"
import { resolvePayments, type ResolvedPayments, type TenderedPayment } from "@vysesystem/schemas"
import { paymentMethods } from "@/_lib/constants"
import { formatCurrency } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import { fieldClass } from "@/_components/Modals/FormField"

export type PaymentLine = { id: string, method: PaymentMethod, amountText: string }

// Estado do pagamento no caixa: uma forma só (com "valor recebido" no dinheiro) ou dividido em várias linhas
export type PaymentState = {
    split: boolean
    method: PaymentMethod
    receivedText: string
    lines: PaymentLine[]
}

export const initialPaymentState: PaymentState = { split: false, method: "MONEY", receivedText: "", lines: [] }

function newLine(method: PaymentMethod, amount?: number): PaymentLine {
    return { id: crypto.randomUUID(), method, amountText: amount !== undefined && amount > 0 ? amount.toFixed(2) : "" }
}

// O que o cliente entregou em cada forma, no formato da API
export function toTendered(state: PaymentState, total: number): TenderedPayment[] {
    if (!state.split) {
        const received = toNumber(state.receivedText)
        const amount = state.method === "MONEY" && received !== undefined && !Number.isNaN(received) ? received : total
        return [{ method: state.method, amount }]
    }
    return state.lines
        .map(line => ({ method: line.method, amount: toNumber(line.amountText) ?? 0 }))
        .filter(line => !Number.isNaN(line.amount) && line.amount > 0)
}

// Forma usada quando a venda fica pendente (o pagamento ainda não aconteceu)
export function pendingMethod(state: PaymentState): PaymentMethod {
    return state.split ? state.lines[0]?.method ?? state.method : state.method
}

export function resolvePaymentState(state: PaymentState, total: number): ResolvedPayments {
    return resolvePayments(total, toTendered(state, total))
}

interface PaymentEditorProps {
    total: number
    value: PaymentState
    onChange: (value: PaymentState) => void
}

export default function PaymentEditor({ total, value, onChange }: PaymentEditorProps) {
    const result = resolvePaymentState(value, total)
    const received = toNumber(value.receivedText)
    const receivedError = !value.split && value.method === "MONEY" && received !== undefined && (Number.isNaN(received) || received < total)

    function startSplit() {
        onChange({ ...value, split: true, lines: [newLine(value.method, total), newLine(value.method === "MONEY" ? "PIX" : "MONEY")] })
    }

    function updateLine(id: string, patch: Partial<PaymentLine>) {
        onChange({ ...value, lines: value.lines.map(line => line.id === id ? { ...line, ...patch } : line) })
    }

    function removeLine(id: string) {
        const lines = value.lines.filter(line => line.id !== id)
        onChange(lines.length <= 1
            ? { ...value, split: false, method: lines[0]?.method ?? value.method, lines: [] }
            : { ...value, lines })
    }

    // Preenche a linha com o que falta para fechar o total
    function fillRemaining(id: string) {
        const others = value.lines.filter(line => line.id !== id).reduce((sum, line) => sum + (toNumber(line.amountText) || 0), 0)
        const missing = Math.max(0, Math.round((total - others) * 100) / 100)
        updateLine(id, { amountText: missing > 0 ? missing.toFixed(2) : "" })
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-row items-center justify-between">
                <span className="text-[14px] text-[var(--sub-text)]">Forma de pagamento</span>
                <button
                    type="button"
                    onClick={value.split ? () => onChange({ ...value, split: false, method: value.lines[0]?.method ?? value.method, lines: [] }) : startSplit}
                    className="text-[14px] text-[var(--text-head)] hover:brightness-75 transition-fast cursor-pointer"
                >
                    {value.split ? "Pagar com uma forma" : "Dividir pagamento"}
                </button>
            </div>

            {!value.split ? (
                <>
                    <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-2 gap-2">
                        {paymentMethods.map(method => (
                            <button
                                key={method.value}
                                type="button"
                                role="radio"
                                aria-checked={value.method === method.value}
                                onClick={() => onChange({ ...value, method: method.value })}
                                className={clsx(
                                    "px-3 py-2 border-2 rounded-[15px] text-[14px] transition-normal cursor-pointer",
                                    value.method === method.value
                                        ? "bg-[var(--middleground)] border-[var(--middleground)]"
                                        : "border-[var(--foreground)] hover:border-[var(--middleground)]",
                                )}
                            >
                                {method.label}
                            </button>
                        ))}
                    </div>
                    {value.method === "MONEY" && (
                        <label className="flex flex-col gap-1">
                            <span className="text-[14px] text-[var(--sub-text)]">Valor recebido (R$)</span>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                placeholder={total.toFixed(2)}
                                value={value.receivedText}
                                onChange={(e) => onChange({ ...value, receivedText: e.target.value })}
                                className={fieldClass}
                            />
                            {receivedError && <span role="alert" className="text-[13px] text-red-400">Valor recebido menor que o total</span>}
                        </label>
                    )}
                </>
            ) : (
                <div className="flex flex-col gap-2">
                    {value.lines.map((line, index) => (
                        <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-center">
                            <select
                                aria-label={`Forma do pagamento ${index + 1}`}
                                value={line.method}
                                onChange={(e) => updateLine(line.id, { method: e.target.value as PaymentMethod })}
                                className={fieldClass}
                            >
                                {paymentMethods.map(method => (
                                    <option key={method.value} value={method.value} className="bg-[var(--background)]">{method.label}</option>
                                ))}
                            </select>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                aria-label={`Valor do pagamento ${index + 1}`}
                                placeholder="0,00"
                                value={line.amountText}
                                onChange={(e) => updateLine(line.id, { amountText: e.target.value })}
                                onDoubleClick={() => fillRemaining(line.id)}
                                className={fieldClass}
                            />
                            <button
                                type="button"
                                aria-label={`Remover pagamento ${index + 1}`}
                                onClick={() => removeLine(line.id)}
                                className="p-1 rounded-full hover:bg-[var(--foreground)] transition-fast cursor-pointer"
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-400">
                                    <path d="M18 6 6 18" />
                                    <path d="m6 6 12 12" />
                                </svg>
                            </button>
                        </div>
                    ))}
                    <div className="flex flex-row items-center justify-between">
                        <button
                            type="button"
                            onClick={() => onChange({ ...value, lines: [...value.lines, newLine(value.lines.some(line => line.method === "MONEY") ? "PIX" : "MONEY")] })}
                            disabled={value.lines.length >= 5}
                            className="text-[14px] px-3 py-1 rounded-[15px] bg-[var(--foreground)] hover:bg-[var(--middleground)] transition-fast disabled:text-[var(--sub-text)] enabled:cursor-pointer"
                        >
                            + Adicionar forma
                        </button>
                        <span className="text-[13px] text-[var(--sub-text)]">Clique duas vezes no valor para completar</span>
                    </div>
                    {!result.ok && (
                        <span role="alert" className="text-[13px] text-red-400">
                            {result.missing > 0 ? `Faltam ${formatCurrency(result.missing)} para fechar o total` : result.error}
                        </span>
                    )}
                </div>
            )}
        </div>
    )
}