"use client"

import { useEffect, useRef, useState } from "react"
import toast from "react-hot-toast"
import type { ProductImportFormat, ProductImportResult } from "@vysesystem/types"
import { MAX_IMPORT_LENGTH, formatQuantity } from "@/_lib/schemas"
import { formatCnpj, formatCurrency } from "@/_lib/format"
import { toNumber } from "@/_hooks/use-entity-form"
import { useImportProducts } from "@/_hooks/use-products"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    open: boolean
    onClose: () => void
}

type ImportFile = { name: string, format: ProductImportFormat, content: string }

const TEMPLATE = "\uFEFFCódigo;Nome;Código de barras;Unidade;Preço de venda;Custo;Estoque;Estoque mínimo;Peso;NCM\r\n;Café torrado 500 g;;UN;18,90;12,00;30;5;0,5;09012100\r\n;Queijo minas;;KG;39,90;25,00;4,500;1;;04061010\r\n"
const TEMPLATE_URL = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`

const ACTION_LABELS = {
    create: { label: "Novo", className: "text-green-500" },
    update: { label: "Atualiza", className: "" },
    error: { label: "Erro", className: "text-red-400" },
} as const

// Planilhas salvas pelo Excel no Brasil costumam vir em Windows-1252; UTF-8 inválido denuncia isso
async function readText(file: File) {
    const bytes = await file.arrayBuffer()
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    } catch {
        return new TextDecoder("windows-1252").decode(bytes)
    }
}

// Importa produtos de uma planilha CSV ou do XML da NF-e do fornecedor: escolhe o arquivo, confere e confirma
export default function ModalImportProducts({ open, onClose }: Props) {
    const importProducts = useImportProducts()
    const inputRef = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<ImportFile | null>(null)
    const [preview, setPreview] = useState<ProductImportResult | null>(null)
    const [markupText, setMarkupText] = useState("50")
    const [registerPurchase, setRegisterPurchase] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!open) return
        setFile(null)
        setPreview(null)
        setMarkupText("50")
        setRegisterPurchase(true)
        setError(null)
        if (inputRef.current) inputRef.current.value = ""
    }, [open])

    const markup = toNumber(markupText)
    const validMarkup = markup !== undefined && markup >= 0 && markup <= 1000

    async function send(target: ImportFile, commit: boolean, options = { registerPurchase, markup }) {
        setError(null)
        try {
            const result = await importProducts.mutateAsync({
                format: target.format,
                content: target.content,
                commit,
                registerPurchase: options.registerPurchase,
                markupPercent: options.markup,
            })
            if (!commit) return setPreview(result)
            toast.success(result.purchaseNumber
                ? `Nota importada na entrada #${result.purchaseNumber}`
                : `${result.created} produto(s) criado(s) e ${result.updated} atualizado(s)`)
            onClose()
        } catch (err) {
            if (!commit) setPreview(null)
            setError(err instanceof Error ? err.message : "Não foi possível ler o arquivo")
        }
    }

    async function selectFile(selected: File | undefined) {
        if (!selected) return
        setPreview(null)
        setFile(null)
        setError(null)
        if (selected.size > MAX_IMPORT_LENGTH) return setError("Arquivo grande demais (até 2 MB)")
        const content = await readText(selected)
        const next: ImportFile = { name: selected.name, format: content.trimStart().startsWith("<") ? "nfe" : "csv", content }
        setFile(next)
        await send(next, false)
    }

    const isNfe = file?.format === "nfe"
    const importable = preview ? preview.created + preview.updated : 0
    const blockedByPurchase = isNfe && registerPurchase && (preview?.invoice?.alreadyImported || (preview?.errors ?? 0) > 0)
    const canImport = Boolean(file && preview && importable > 0 && !blockedByPurchase && validMarkup && !importProducts.isPending)

    return (
        <Modal open={open} title="Importar Produtos" onClose={onClose} locked={importProducts.isPending} className="max-w-3xl">
            <div className="flex flex-col gap-4">
                <p className="text-[var(--sub-text)]">
                    Use uma planilha CSV ou o XML da NF-e do fornecedor. Nada é gravado antes de você conferir.{" "}
                    <a href={TEMPLATE_URL} download="modelo-produtos.csv" className="text-[var(--text-head)] hover:brightness-75 transition-fast">Baixar modelo de planilha</a>
                </p>
                <input
                    ref={inputRef}
                    type="file"
                    accept=".csv,.txt,.xml,text/csv,text/xml,application/xml"
                    aria-label="Arquivo de produtos"
                    onChange={(e) => void selectFile(e.target.files?.[0])}
                    className={`${fieldClass} file:mr-3 file:px-3 file:py-1 file:rounded-[15px] file:border-0 file:bg-[var(--foreground)] file:text-[var(--text)] file:cursor-pointer`}
                />

                {isNfe && preview?.invoice && (
                    <div className="flex flex-col gap-3 p-4 border-2 border-[var(--foreground)] rounded-[15px]">
                        <div className="flex flex-col">
                            <span className="text-[18px] font-medium">NF-e {preview.invoice.number} · {preview.invoice.supplierName}</span>
                            <span className="text-[14px] text-[var(--sub-text)]">CNPJ {formatCnpj(preview.invoice.supplierCnpj)} · {formatCurrency(preview.invoice.total)}</span>
                        </div>
                        <label className="flex flex-row items-center gap-2 cursor-pointer w-fit">
                            <input
                                type="checkbox"
                                checked={registerPurchase}
                                onChange={(e) => {
                                    setRegisterPurchase(e.target.checked)
                                    if (file) void send(file, false, { registerPurchase: e.target.checked, markup })
                                }}
                                className="accent-[var(--text-head)] w-4 h-4"
                            />
                            <span>
                                Registrar a entrada no estoque
                                {preview.invoice.payables > 0 && ` e ${preview.invoice.payables} ${preview.invoice.payables === 1 ? "conta" : "contas"} a pagar`}
                            </span>
                        </label>
                        {preview.created > 0 && (
                            <FormField label="Margem sobre o custo para o preço dos produtos novos (%)" error={validMarkup ? undefined : "Margem inválida"} className="max-w-[420px]">
                                <input
                                    value={markupText}
                                    inputMode="decimal"
                                    onChange={(e) => setMarkupText(e.target.value)}
                                    onBlur={() => { if (file && validMarkup) void send(file, false) }}
                                    className={fieldClass}
                                />
                            </FormField>
                        )}
                        {preview.invoice.alreadyImported && registerPurchase && (
                            <span role="alert" className="text-[14px] text-red-400">Esta nota já entrou no estoque. Cancele a entrada anterior para importá-la de novo.</span>
                        )}
                    </div>
                )}

                {importProducts.isPending && !preview && <span className="text-[var(--sub-text)]">Lendo o arquivo</span>}
                {error && <span role="alert" className="text-[14px] text-red-400">{error}</span>}

                {preview && (
                    <>
                        <span aria-live="polite" className="text-[14px] text-[var(--sub-text)]">
                            {preview.created} novo(s) · {preview.updated} atualizado(s)
                            {preview.errors > 0 && <span className="text-red-400"> · {preview.errors} com erro{isNfe && registerPurchase ? "" : " (ficam de fora)"}</span>}
                        </span>
                        <div className="overflow-auto max-h-[40vh]">
                            <table className="w-full text-[15px]">
                                <thead>
                                    <tr className="text-left">
                                        <th className="p-2">{isNfe ? "Item" : "Linha"}</th>
                                        <th className="p-2">Produto</th>
                                        <th className="p-2 text-right">Estoque</th>
                                        <th className="p-2 text-right">Custo</th>
                                        <th className="p-2 text-right">Preço</th>
                                        <th className="p-2">Situação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {preview.rows.map(row => (
                                        <tr key={row.line} className="border-t-2 border-[var(--foreground)] align-top">
                                            <td className="p-2 text-[var(--sub-text)]">{row.line}</td>
                                            <td className="p-2">
                                                <span className="block">{row.name || "-"}</span>
                                                <span className="text-[13px] text-[var(--sub-text)]">{[row.code && `Cód. ${row.code}`, row.barcode].filter(Boolean).join(" · ")}</span>
                                                {row.error && <span className="block text-[13px] text-red-400">{row.error}</span>}
                                            </td>
                                            <td className="p-2 text-right whitespace-nowrap">{row.quantity > 0 ? `+${formatQuantity(row.quantity, row.unit)}` : "-"}</td>
                                            <td className="p-2 text-right whitespace-nowrap">{formatCurrency(row.unitCost)}</td>
                                            <td className="p-2 text-right whitespace-nowrap">{formatCurrency(row.finalPrice)}</td>
                                            <td className={`p-2 ${ACTION_LABELS[row.action].className}`}>{ACTION_LABELS[row.action].label}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {!isNfe && preview.updated > 0 && (
                            <span className="text-[13px] text-[var(--sub-text)]">O estoque dos produtos já cadastrados não muda pela planilha: use Ajustar Estoque ou uma entrada.</span>
                        )}
                    </>
                )}

                <div className="flex justify-end gap-3">
                    <button type="button" onClick={onClose} disabled={importProducts.isPending} className={modalSecondaryButton}>Cancelar</button>
                    <button type="button" onClick={() => file && void send(file, true)} disabled={!canImport} className={modalPrimaryButton}>
                        {importProducts.isPending && preview ? "Importando" : preview ? `Importar ${importable} ${isNfe ? (importable === 1 ? "item" : "itens") : (importable === 1 ? "produto" : "produtos")}` : "Importar"}
                    </button>
                </div>
            </div>
        </Modal>
    )
}
