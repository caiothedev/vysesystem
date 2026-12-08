import type { PaymentMethod } from "@vysesystem/types"
import { resolvePayments, type ResolvedPayments, type TenderedPayment } from "@vysesystem/schemas"
import { formatCurrency, paymentMethods } from "@/format"

export type PaymentLine = { id: string, method: PaymentMethod, amountText: string }

export function newPaymentLine(method: PaymentMethod = "MONEY"): PaymentLine {
    return { id: crypto.randomUUID(), method, amountText: "" }
}

function parseAmount(text: string): number | undefined {
    const value = Number(text.trim().replace(",", "."))
    return text.trim() === "" || Number.isNaN(value) ? undefined : value
}

// Com uma forma só e sem valor, o cliente paga o total exato nela
export function toTendered(lines: PaymentLine[], total: number): TenderedPayment[] {
    if (lines.length === 1 && parseAmount(lines[0].amountText) === undefined) return [{ method: lines[0].method, amount: total }]
    return lines
        .map(line => ({ method: line.method, amount: parseAmount(line.amountText) ?? 0 }))
        .filter(line => line.amount > 0)
}

export function resolveLines(lines: PaymentLine[], total: number): ResolvedPayments {
    return resolvePayments(total, toTendered(lines, total))
}

interface PaymentLinesProps {
    lines: PaymentLine[]
    total: number
    onChange: (lines: PaymentLine[]) => void
    fieldClass: string
}

// Formas de pagamento da venda: uma linha por forma; dinheiro acima do total vira troco
export default function PaymentLines({ lines, total, onChange, fieldClass }: PaymentLinesProps) {
    const result = resolveLines(lines, total)
    const update = (id: string, patch: Partial<PaymentLine>) => onChange(lines.map(line => line.id === id ? { ...line, ...patch } : line))

    return (
        <div className="flex flex-col gap-2">
            {lines.map((line, index) => (
                <div key={line.id} className="grid grid-cols-[1fr_120px_auto] items-center gap-2">
                    <select
                        aria-label={`Forma do pagamento ${index + 1}`}
                        value={line.method}
                        onChange={e => update(line.id, { method: e.target.value as PaymentMethod })}
                        className={fieldClass}
                    >
                        {paymentMethods.map(method => <option key={method.value} value={method.value}>{method.label}</option>)}
                    </select>
                    <input
                        inputMode="decimal"
                        aria-label={`Valor do pagamento ${index + 1}`}
                        placeholder={lines.length === 1 ? total.toFixed(2) : "0,00"}
                        value={line.amountText}
                        onChange={e => update(line.id, { amountText: e.target.value })}
                        className={fieldClass}
                    />
                    <button
                        type="button"
                        onClick={() => onChange(lines.filter(l => l.id !== line.id))}
                        disabled={lines.length === 1}
                        aria-label={`Remover pagamento ${index + 1}`}
                        className="rounded-full p-1 text-red-400 enabled:hover:bg-foreground disabled:opacity-30"
                    >
                        ✕
                    </button>
                </div>
            ))}
            <div className="flex items-center justify-between text-sm">
                <button
                    type="button"
                    onClick={() => onChange([...lines, newPaymentLine(lines.some(line => line.method === "MONEY") ? "PIX" : "MONEY")])}
                    disabled={lines.length >= 5}
                    className="rounded-[15px] bg-foreground px-3 py-1 enabled:hover:bg-middleground disabled:text-sub-text"
                >
                    + Dividir pagamento
                </button>
                {result.ok
                    ? result.change > 0 && <span>Troco: <strong>{formatCurrency(result.change)}</strong></span>
                    : total > 0 && <span role="alert" className="text-red-400">{result.missing > 0 ? `Faltam ${formatCurrency(result.missing)}` : result.error}</span>}
            </div>
        </div>
    )
}