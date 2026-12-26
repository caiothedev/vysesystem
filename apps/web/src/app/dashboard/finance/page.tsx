"use client"

import { useEffect, useState } from "react"
import { ColumnDef, PaginationState, SortingState, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import type { FinancialEntry, FinancialEntryType, FinancialTotals } from "@vysesystem/types"
import type { FinancialEntryFilter } from "@vysesystem/api-client"
import { cn } from "@/_lib/utils"
import { formatCurrency, formatDateOnly, localDate } from "@/_lib/format"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { useFinancialEntries, useFinancialSummary } from "@/_hooks/use-finance"
import { useCan } from "@/_hooks/use-permission"

import StatCard from "@/_components/SalesUi/StatCard"
import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import Combobox from "@/_components/RegisterUi/Combobox"
import ClearFiltersButton from "@/_components/RegisterUi/ClearFiltersButton"
import DataTable from "@/_components/RegisterUi/DataTable"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import ModalFinancialEntryDetails from "@/_components/FinanceUi/ModalFinancialEntryDetails"
import ModalFinancialEntryForm from "@/_components/FinanceUi/ModalFinancialEntryForm"
import { entryStatus } from "@/_components/FinanceUi/entry-status"

const NO_ENTRIES: FinancialEntry[] = []
const PAGE_SIZE = 20

const statusItems: { value: FinancialEntryFilter, label: string }[] = [
    { value: "OPEN", label: "Em aberto" },
    { value: "OVERDUE", label: "Vencidas" },
    { value: "PAID", label: "Quitadas" },
    { value: "CANCELLED", label: "Canceladas" },
]

const columns: ColumnDef<FinancialEntry>[] = [
    { accessorKey: "dueDate", header: "Vencimento", cell: ({ getValue }) => formatDateOnly(getValue() as string) },
    {
        accessorKey: "description",
        header: "Descrição",
        cell: ({ row }) => row.original.installments > 1
            ? `${row.original.description} (${row.original.installment}/${row.original.installments})`
            : row.original.description,
    },
    { accessorKey: "partyName", header: "Cliente / Fornecedor", cell: ({ getValue }) => (getValue() as string | undefined) || "-" },
    { accessorKey: "category", header: "Categoria", enableSorting: false, cell: ({ getValue }) => (getValue() as string) || "-" },
    { accessorKey: "amount", header: "Valor", cell: ({ getValue }) => formatCurrency(getValue() as number) },
    { accessorKey: "remaining", header: "Restante", enableSorting: false, cell: ({ getValue }) => formatCurrency(getValue() as number) },
    {
        accessorKey: "status",
        header: "Situação",
        enableSorting: false,
        cell: ({ row }) => {
            const status = entryStatus(row.original)
            return <span className={status.className}>{status.label}</span>
        },
    },
]

const countLabel = ({ count }: FinancialTotals) => `${count} ${count === 1 ? "conta" : "contas"}`

export default function Finance() {
    const canRead = useCan("credit.receive")
    const canManage = useCan("finance.manage")

    const [selectedType, setSelectedType] = useState<FinancialEntryType>("RECEIVABLE")
    // O operador de caixa só recebe fiado: não vê as contas a pagar
    const type: FinancialEntryType = canManage ? selectedType : "RECEIVABLE"
    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [search, setSearch] = useState("")
    const [status, setStatus] = useState("OPEN")
    const debouncedSearch = useDebouncedValue(search.trim())
    const today = localDate()

    const { data: page, isLoading, isFetching, error } = useFinancialEntries({
        type,
        status: (status || undefined) as FinancialEntryFilter | undefined,
        today,
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    }, { enabled: canRead })
    const { data: summary } = useFinancialSummary({ enabled: canRead })
    const totals = type === "PAYABLE" ? summary?.payable : summary?.receivable

    const data = page?.items ?? NO_ENTRIES
    const total = page?.total ?? 0
    const totalPages = page?.totalPages ?? 1

    const [isFormOpen, setIsFormOpen] = useState(false)
    const [details, setDetails] = useState<FinancialEntry | null>(null)

    function resetPage() {
        setPagination(prev => ({ ...prev, pageIndex: 0 }))
    }

    useEffect(() => {
        if (pagination.pageIndex >= totalPages) setPagination(prev => ({ ...prev, pageIndex: totalPages - 1 }))
    }, [pagination.pageIndex, totalPages])

    const table = useReactTable({
        data,
        columns,
        state: { sorting, pagination },
        getRowId: (entry) => entry.id,
        manualPagination: true,
        manualSorting: true,
        rowCount: total,
        enableMultiSort: false,
        getCoreRowModel: getCoreRowModel(),
        onSortingChange: (updater) => {
            setSorting(updater)
            resetPage()
        },
        onPaginationChange: setPagination,
    })

    if (!canRead) {
        return (
            <div className="w-full h-full flex items-center justify-center p-[18px] text-[var(--sub-text)]">
                Seu papel nesta empresa não tem acesso ao financeiro.
            </div>
        )
    }

    return (
        <>
            <div className="w-full h-full flex flex-col gap-[15px] p-[18px]">
                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-xl font-semibold">Financeiro</h2>
                        <span className="text-[var(--sub-text)]">
                            {canManage ? "Contas a pagar, contas a receber e fiado dos clientes." : "Fiado e contas a receber dos clientes."}
                        </span>
                    </div>
                    {canManage && (
                        <div role="radiogroup" aria-label="Tipo de conta" className="flex flex-row gap-2">
                            {([["RECEIVABLE", "A receber"], ["PAYABLE", "A pagar"]] as const).map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={type === value}
                                    onClick={() => {
                                        setSelectedType(value)
                                        resetPage()
                                    }}
                                    className={cn(
                                        "px-[15px] py-[5px] border-2 rounded-[15px] transition-normal cursor-pointer",
                                        type === value ? "bg-[var(--middleground)] border-[var(--middleground)]" : "border-[var(--foreground)] hover:border-[var(--middleground)]",
                                    )}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {totals && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <StatCard title={type === "PAYABLE" ? "Total a pagar" : "Total a receber"} value={formatCurrency(totals.open.amount)} description={countLabel(totals.open)} highlight />
                        <StatCard title="Vencidas" value={formatCurrency(totals.overdue.amount)} description={countLabel(totals.overdue)} />
                        <StatCard title="Vencem em 7 dias" value={formatCurrency(totals.dueSoon.amount)} description={countLabel(totals.dueSoon)} />
                    </div>
                )}

                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-row flex-wrap items-center gap-[15px]">
                        <SearchInput
                            placeholder="Descrição, nome ou categoria..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                resetPage()
                            }}
                        />
                        <Combobox
                            items={statusItems}
                            entity="status"
                            translatedEntity="status"
                            placeholder="Situação"
                            value={status}
                            onValueChange={(value) => {
                                setStatus(value)
                                resetPage()
                            }}
                        />
                        <ClearFiltersButton
                            onClear={() => {
                                setSearch("")
                                setStatus("")
                                setSorting([])
                                resetPage()
                            }}
                        />
                    </div>
                    {canManage && <ToolbarButton onClick={() => setIsFormOpen(true)}>+ Nova conta</ToolbarButton>}
                </div>
                <DataTable
                    table={table}
                    onRowClick={setDetails}
                    rowLabel={(entry) => `Ver a conta ${entry.description}`}
                    emptyMessage={isLoading
                        ? "Carregando contas"
                        : error
                            ? `Não foi possível carregar as contas: ${error.message}`
                            : debouncedSearch || status
                                ? "Nenhuma conta encontrada com esses filtros."
                                : type === "PAYABLE"
                                    ? "Nenhuma conta a pagar. Lance aluguel, energia e outras despesas em \"Nova conta\"."
                                    : "Nenhuma conta a receber. As vendas fiadas aparecem aqui."}
                />
                <PaginationBar
                    page={pagination.pageIndex + 1}
                    totalPages={totalPages}
                    onPageChange={(next) => table.setPageIndex(next - 1)}
                    isFetching={isFetching && !isLoading}
                    summary={countLabel({ amount: 0, count: total })}
                />
            </div>
            <ModalFinancialEntryForm open={isFormOpen} type={type} onClose={() => setIsFormOpen(false)} />
            <ModalFinancialEntryDetails entry={details} onClose={() => setDetails(null)} onChanged={setDetails} />
        </>
    )
}
