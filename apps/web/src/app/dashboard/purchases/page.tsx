"use client"

import { useEffect, useState } from "react"
import { ColumnDef, PaginationState, SortingState, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { Purchase, PurchaseStatus } from "@vysesystem/types"
import { purchaseStatuses } from "@/_lib/constants"
import { formatCurrency, formatDateTime } from "@/_lib/format"
import { formatQuantity, toQuantity } from "@/_lib/schemas"
import { useCancelPurchase, useCreatePurchase, usePurchases } from "@/_hooks/use-purchases"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { useCan } from "@/_hooks/use-permission"

import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import Combobox from "@/_components/RegisterUi/Combobox"
import ClearFiltersButton from "@/_components/RegisterUi/ClearFiltersButton"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import DataTable from "@/_components/RegisterUi/DataTable"
import ModalConfirmDelete from "@/_components/Modals/ModalConfirmDelete"
import ModalPurchaseForm, { type PurchaseFormData } from "@/_components/PurchasesUi/ModalPurchaseForm"
import ModalPurchaseDetails from "@/_components/PurchasesUi/ModalPurchaseDetails"

const NO_PURCHASES: Purchase[] = []
const PAGE_SIZE = 20
const statusItems = Object.entries(purchaseStatuses).map(([value, { label }]) => ({ value, label }))

const columns: ColumnDef<Purchase>[] = [
    { accessorKey: "number", header: "Nº", cell: ({ getValue }) => `#${getValue() as number}` },
    { accessorKey: "createdAt", header: "Data", cell: ({ getValue }) => formatDateTime(getValue() as string) },
    { accessorKey: "supplierName", header: "Fornecedor" },
    { accessorKey: "invoiceNumber", header: "Nota fiscal", enableSorting: false, cell: ({ getValue }) => (getValue() as string | undefined) || "-" },
    {
        id: "items",
        header: "Itens",
        enableSorting: false,
        cell: ({ row }) => {
            const units = toQuantity(row.original.items.reduce((sum, item) => sum + item.quantity, 0))
            return `${row.original.items.length} (${formatQuantity(units)} un)`
        },
    },
    { accessorKey: "total", header: "Total", cell: ({ getValue }) => formatCurrency(getValue() as number) },
    {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => {
            const status = purchaseStatuses[getValue() as PurchaseStatus]
            return <span className={status.className}>{status.label}</span>
        },
    },
    { accessorKey: "userName", header: "Registrada por", enableSorting: false, cell: ({ getValue }) => (getValue() as string | undefined) || "-" },
]

export default function Purchases() {
    const canRead = useCan("purchases.read")
    const canWrite = useCan("purchases.write")

    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [search, setSearch] = useState("")
    const [status, setStatus] = useState("")
    const debouncedSearch = useDebouncedValue(search.trim())

    // Busca (fornecedor, nota ou número), filtro, ordenação e paginação no servidor
    const { data: page, isLoading, isFetching, error } = usePurchases({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        status: (status || undefined) as PurchaseStatus | undefined,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    })
    const data = page?.items ?? NO_PURCHASES
    const total = page?.total ?? 0
    const totalPages = page?.totalPages ?? 1

    const createPurchase = useCreatePurchase()
    const cancelPurchase = useCancelPurchase()

    const [isFormOpen, setIsFormOpen] = useState(false)
    const [details, setDetails] = useState<Purchase | null>(null)
    const [cancelling, setCancelling] = useState<Purchase | null>(null)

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
        getRowId: (purchase) => purchase.id,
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

    async function handleCreate(input: PurchaseFormData) {
        await createPurchase.mutateAsync(input)
    }

    async function handleCancel() {
        if (!cancelling) return
        try {
            const updated = await cancelPurchase.mutateAsync(cancelling.id)
            setDetails(prev => prev?.id === updated.id ? updated : prev)
        } catch {
            // O erro já foi exibido ao usuário (ex.: estoque já vendido)
        }
        setCancelling(null)
    }

    if (!canRead) {
        return (
            <div className="w-full h-full flex items-center justify-center p-[18px] text-[var(--sub-text)]">
                Seu papel nesta empresa não tem acesso às entradas de mercadoria.
            </div>
        )
    }

    return (
        <>
            <div className="w-full h-full flex flex-col space-y-[15px] p-[18px]">
                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-row flex-wrap items-center gap-[15px]">
                        <SearchInput
                            placeholder="Fornecedor, nota ou nº..."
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
                            placeholder="Status"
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
                    {canWrite && (
                        <div className="flex flex-row items-center gap-2">
                            <ToolbarButton onClick={() => setIsFormOpen(true)}>+ Nova entrada</ToolbarButton>
                        </div>
                    )}
                </div>
                <DataTable
                    table={table}
                    onRowClick={setDetails}
                    emptyMessage={isLoading
                        ? "Carregando entradas"
                        : error
                            ? `Não foi possível carregar as entradas: ${error.message}`
                            : debouncedSearch || status
                                ? "Nenhuma entrada encontrada com esses filtros."
                                : "Nenhuma entrada registrada. Registre as compras dos fornecedores para repor o estoque."}
                />
                <PaginationBar
                    page={pagination.pageIndex + 1}
                    totalPages={totalPages}
                    onPageChange={(next) => table.setPageIndex(next - 1)}
                    isFetching={isFetching && !isLoading}
                    summary={`${total} ${total === 1 ? "entrada" : "entradas"}`}
                />
            </div>
            <ModalPurchaseForm
                open={isFormOpen}
                isSaving={createPurchase.isPending}
                onClose={() => setIsFormOpen(false)}
                onSave={handleCreate}
            />
            <ModalPurchaseDetails
                purchase={details}
                canCancel={canWrite}
                onClose={() => setDetails(null)}
                onCancel={setCancelling}
            />
            <ModalConfirmDelete
                open={cancelling !== null}
                title={cancelling ? `Cancelar entrada #${cancelling.number}` : "Cancelar entrada"}
                description="Os itens desta entrada saem do estoque. Se algum produto já não tiver a quantidade em estoque, o cancelamento é recusado. O custo dos produtos não volta ao valor anterior."
                confirmLabel="Cancelar entrada"
                pendingLabel="Cancelando"
                onClose={() => setCancelling(null)}
                onConfirm={handleCancel}
            />
        </>
    )
}