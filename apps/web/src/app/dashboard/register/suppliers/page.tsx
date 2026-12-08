"use client"

import { useEffect, useState } from "react"
import {
    ColumnDef,
    PaginationState,
    RowSelectionState,
    SortingState,
    getCoreRowModel,
    useReactTable,
} from "@tanstack/react-table"
import { Supplier } from "@vysesystem/types"
import type { SupplierInput } from "@/_lib/schemas"
import { formatCnpj } from "@/_lib/format"
import { useCreateSupplier, useDeleteSuppliers, useSuppliers, useUpdateSupplier } from "@/_hooks/use-suppliers"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { useCan } from "@/_hooks/use-permission"

import CheckboxInput from "@/_components/RegisterUi/CheckboxInput"
import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import ClearFiltersButton from "@/_components/RegisterUi/ClearFiltersButton"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import DataTable from "@/_components/RegisterUi/DataTable"
import ModalConfirmDelete from "@/_components/Modals/ModalConfirmDelete"
import ModalSupplierForm from "@/_components/SuppliersUi/ModalSupplierForm"

const NO_SUPPLIERS: Supplier[] = []
const PAGE_SIZE = 20

function orDash(value: string | undefined) {
    return value || "-"
}

const columns: ColumnDef<Supplier>[] = [
    {
        id: "select",
        header: ({ table }) => (
            <CheckboxInput checked={table.getIsAllPageRowsSelected()} onChange={table.getToggleAllPageRowsSelectedHandler()} />
        ),
        cell: ({ row }) => (
            <CheckboxInput checked={row.getIsSelected()} disabled={!row.getCanSelect()} onChange={row.getToggleSelectedHandler()} />
        ),
        enableSorting: false,
    },
    { accessorKey: "name", header: "Nome" },
    {
        accessorKey: "cnpj",
        header: "CNPJ",
        cell: ({ getValue }) => {
            const cnpj = getValue() as string | undefined
            return <span className="whitespace-nowrap">{cnpj ? formatCnpj(cnpj) : "-"}</span>
        },
    },
    { accessorKey: "email", header: "E-mail", cell: ({ getValue }) => orDash(getValue() as string | undefined) },
    { accessorKey: "phone", header: "Telefone", cell: ({ getValue }) => orDash(getValue() as string | undefined) },
]

export default function Suppliers() {
    const canRead = useCan("suppliers.read")
    const canWrite = useCan("suppliers.write")

    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
    const [search, setSearch] = useState("")
    const debouncedSearch = useDebouncedValue(search.trim())

    // Busca (nome, CNPJ ou e-mail), ordenação e paginação no servidor
    const { data: page, isLoading, isFetching, error } = useSuppliers({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    }, { enabled: canRead })
    const data = page?.items ?? NO_SUPPLIERS
    const total = page?.total ?? 0
    const totalPages = page?.totalPages ?? 1

    const createSupplier = useCreateSupplier()
    const updateSupplier = useUpdateSupplier()
    const deleteSuppliers = useDeleteSuppliers()

    // undefined: fechado; null: novo fornecedor; Supplier: edição
    const [editing, setEditing] = useState<Supplier | null | undefined>(undefined)
    const [isDeleteOpen, setIsDeleteOpen] = useState(false)
    const [deleteCount, setDeleteCount] = useState(0)

    function resetPage() {
        setPagination(prev => ({ ...prev, pageIndex: 0 }))
        setRowSelection({})
    }

    // Se a página atual deixou de existir (ex.: depois de excluir), vai para a última
    useEffect(() => {
        if (pagination.pageIndex >= totalPages) setPagination(prev => ({ ...prev, pageIndex: totalPages - 1 }))
    }, [pagination.pageIndex, totalPages])

    const table = useReactTable({
        data,
        columns,
        state: { sorting, pagination, rowSelection },
        getRowId: (supplier) => supplier.id,
        manualPagination: true,
        manualSorting: true,
        rowCount: total,
        enableMultiSort: false,
        enableRowSelection: canWrite,
        getCoreRowModel: getCoreRowModel(),
        onSortingChange: (updater) => {
            setSorting(updater)
            resetPage()
        },
        onPaginationChange: (updater) => {
            setPagination(updater)
            setRowSelection({})
        },
        onRowSelectionChange: setRowSelection,
    })

    const selected = table.getSelectedRowModel().rows.map(row => row.original)
    const single = selected.length === 1 ? selected[0] : null

    async function handleSave(input: SupplierInput) {
        if (editing) await updateSupplier.mutateAsync({ id: editing.id, data: input })
        else await createSupplier.mutateAsync(input)
    }

    async function handleDelete() {
        try {
            await deleteSuppliers.mutateAsync(selected.map(supplier => supplier.id))
        } catch {
            // O erro já foi exibido ao usuário; a lista é recarregada de qualquer forma
        }
        setRowSelection({})
        setIsDeleteOpen(false)
    }

    if (!canRead) {
        return (
            <div className="w-full h-full flex items-center justify-center p-[18px] text-[var(--sub-text)]">
                Seu papel nesta empresa não tem acesso aos fornecedores.
            </div>
        )
    }

    return (
        <>
            <div className="w-full h-full flex flex-col space-y-[15px] p-[18px]">
                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-row items-center gap-[15px]">
                        <SearchInput
                            placeholder="Nome, CNPJ ou e-mail..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                resetPage()
                            }}
                        />
                        <ClearFiltersButton
                            onClear={() => {
                                setSearch("")
                                setSorting([])
                                resetPage()
                            }}
                        />
                    </div>
                    {canWrite && (
                        <div className="flex flex-row flex-wrap items-center gap-2">
                            <ToolbarButton danger disabled={selected.length === 0 || deleteSuppliers.isPending} onClick={() => { setDeleteCount(selected.length); setIsDeleteOpen(true) }}>
                                Excluir
                            </ToolbarButton>
                            <ToolbarButton disabled={!single} onClick={() => single && setEditing(single)}>
                                Editar Fornecedor
                            </ToolbarButton>
                            <ToolbarButton onClick={() => setEditing(null)}>
                                + Adicionar Fornecedor
                            </ToolbarButton>
                        </div>
                    )}
                </div>
                <DataTable
                    table={table}
                    emptyMessage={isLoading
                        ? "Carregando fornecedores"
                        : error
                            ? `Não foi possível carregar os fornecedores: ${error.message}`
                            : debouncedSearch
                                ? "Nenhum fornecedor encontrado."
                                : "Não há fornecedores cadastrados. Adicione um para registrar entradas de mercadoria."}
                />
                <PaginationBar
                    page={pagination.pageIndex + 1}
                    totalPages={totalPages}
                    onPageChange={(next) => table.setPageIndex(next - 1)}
                    isFetching={isFetching && !isLoading}
                    summary={`${selected.length} selecionado(s) · ${total} fornecedor(es)`}
                />
            </div>
            <ModalSupplierForm
                open={editing !== undefined}
                supplier={editing ?? null}
                isSaving={createSupplier.isPending || updateSupplier.isPending}
                onClose={() => setEditing(undefined)}
                onSave={handleSave}
            />
            <ModalConfirmDelete
                open={isDeleteOpen}
                title={deleteCount === 1 ? "Excluir fornecedor" : `Excluir ${deleteCount} fornecedores`}
                description={`${deleteCount === 1 ? "O fornecedor selecionado será excluído" : "Os fornecedores selecionados serão excluídos"} permanentemente. As entradas de mercadoria continuam no histórico, com o nome do fornecedor.`}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={handleDelete}
            />
        </>
    )
}