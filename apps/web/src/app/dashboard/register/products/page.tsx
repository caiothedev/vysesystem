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
import { Product } from "@vysesystem/types"
import { formatQuantity, type ProductInput } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"
import { cn } from "@/_lib/utils"
import { useAdjustStock, useCreateProduct, useDeleteProducts, useLowStockCount, useProducts, useUpdateProduct } from "@/_hooks/use-products"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { useCan } from "@/_hooks/use-permission"

import CheckboxInput from "@/_components/RegisterUi/CheckboxInput"
import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import ClearFiltersButton from "@/_components/RegisterUi/ClearFiltersButton"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import DataTable from "@/_components/RegisterUi/DataTable"
import ModalConfirmDelete from "@/_components/Modals/ModalConfirmDelete"
import ModalProductForm from "@/_components/ProductsUi/ModalProductForm"
import ModalImportProducts from "@/_components/ProductsUi/ModalImportProducts"
import ModalStockAdjust from "@/_components/ProductsUi/ModalStockAdjust"
import ModalStockHistory from "@/_components/ProductsUi/ModalStockHistory"

const NO_PRODUCTS: Product[] = []
const PAGE_SIZE = 20

function stockClass({ quantityInStock, minStock }: Product) {
    if (quantityInStock === 0) return "text-red-400"
    if (minStock > 0 && quantityInStock <= minStock) return "text-yellow-500"
    return ""
}

const columns: ColumnDef<Product>[] = [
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
    { accessorKey: "code", header: "Código" },
    {
        accessorKey: "name",
        header: "Nome",
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span>{row.original.name}</span>
                {row.original.barcode && <span className="text-[13px] text-[var(--sub-text)]">{row.original.barcode}</span>}
            </div>
        ),
    },
    {
        accessorKey: "finalPrice",
        header: "Preço",
        cell: ({ getValue }) => formatCurrency(getValue() as number),
    },
    {
        accessorKey: "unitCost",
        header: "Custo",
        cell: ({ getValue }) => formatCurrency(getValue() as number),
    },
    {
        id: "margin",
        header: "Margem",
        enableSorting: false,
        cell: ({ row }) => {
            const { finalPrice, unitCost } = row.original
            if (finalPrice <= 0) return "-"
            const margin = Math.round(((finalPrice - unitCost) / finalPrice) * 1000) / 10
            return <span className={margin < 0 ? "text-red-400" : ""}>{margin.toLocaleString("pt-BR")}%</span>
        },
    },
    {
        accessorKey: "quantityInStock",
        header: "Estoque",
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span className={stockClass(row.original)}>{formatQuantity(row.original.quantityInStock, row.original.unit)}</span>
                {row.original.minStock > 0 && <span className="text-[13px] text-[var(--sub-text)]">mín. {formatQuantity(row.original.minStock)}</span>}
            </div>
        ),
    },
    {
        accessorKey: "weight",
        header: "Peso",
        cell: ({ getValue }) => {
            const weight = getValue() as number
            return weight ? `${weight.toLocaleString("pt-BR")} kg` : "-"
        },
    },
]

export default function Products() {
    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
    const [search, setSearch] = useState("")
    const [lowStock, setLowStock] = useState(false)
    const debouncedSearch = useDebouncedValue(search.trim())
    const lowStockCount = useLowStockCount()

    // Busca (código, código de barras ou nome), ordenação e paginação no servidor
    const { data: page, isLoading, isFetching, error } = useProducts({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        lowStock: lowStock || undefined,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    })
    const data = page?.items ?? NO_PRODUCTS
    const total = page?.total ?? 0
    const totalPages = page?.totalPages ?? 1

    const createProduct = useCreateProduct()
    const updateProduct = useUpdateProduct()
    const deleteProducts = useDeleteProducts()
    const adjustStock = useAdjustStock()

    const canWrite = useCan("products.write")
    const canAdjust = useCan("stock.adjust")
    const canSeeHistory = useCan("stock.read")

    // undefined: fechado; null: novo produto; Product: edição
    const [editing, setEditing] = useState<Product | null | undefined>(undefined)
    const [adjusting, setAdjusting] = useState<Product | null>(null)
    const [history, setHistory] = useState<Product | null>(null)
    const [isImportOpen, setIsImportOpen] = useState(false)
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
        getRowId: (product) => product.id,
        manualPagination: true,
        manualSorting: true,
        rowCount: total,
        enableMultiSort: false,
        enableRowSelection: canWrite || canAdjust || canSeeHistory,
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

    async function handleSave(input: ProductInput) {
        if (editing) await updateProduct.mutateAsync({ id: editing.id, data: input })
        else await createProduct.mutateAsync(input)
    }

    async function handleDelete() {
        try {
            await deleteProducts.mutateAsync(selected.map(product => product.id))
        } catch {
            // O erro já foi exibido ao usuário; a lista é recarregada de qualquer forma
        }
        setRowSelection({})
        setIsDeleteOpen(false)
    }

    // O modal recebe o produto da lista atual, para mostrar o estoque já atualizado depois de um ajuste
    const historyProduct = history ? data.find(product => product.id === history.id) ?? history : null

    return (
        <>
            <div className="w-full h-full flex flex-col space-y-[15px] p-[18px]">
                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-row flex-wrap items-center gap-[15px]">
                        <SearchInput
                            placeholder="Código, barras ou nome..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                resetPage()
                            }}
                        />
                        {(lowStockCount > 0 || lowStock) && (
                            <button
                                type="button"
                                aria-pressed={lowStock}
                                onClick={() => {
                                    setLowStock(prev => !prev)
                                    resetPage()
                                }}
                                className={cn(
                                    "flex flex-row items-center gap-2 whitespace-nowrap px-[15px] py-[5px] border-2 rounded-[15px] transition-normal cursor-pointer",
                                    lowStock ? "bg-[var(--middleground)] border-[var(--middleground)]" : "border-[var(--foreground)] hover:border-[var(--middleground)]",
                                )}
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-yellow-500" aria-hidden="true">
                                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
                                    <path d="M12 9v4" />
                                    <path d="M12 17h.01" />
                                </svg>
                                Estoque baixo ({lowStockCount})
                            </button>
                        )}
                        <ClearFiltersButton
                            onClear={() => {
                                setSearch("")
                                setLowStock(false)
                                setSorting([])
                                resetPage()
                            }}
                        />
                    </div>
                    <div className="flex flex-row flex-wrap items-center gap-2">
                        {canWrite && (
                            <ToolbarButton danger disabled={selected.length === 0 || deleteProducts.isPending} onClick={() => { setDeleteCount(selected.length); setIsDeleteOpen(true) }}>
                                Excluir
                            </ToolbarButton>
                        )}
                        {canSeeHistory && (
                            <ToolbarButton disabled={!single} onClick={() => single && setHistory(single)}>
                                Histórico
                            </ToolbarButton>
                        )}
                        {canAdjust && (
                            <ToolbarButton disabled={!single} onClick={() => single && setAdjusting(single)}>
                                Ajustar Estoque
                            </ToolbarButton>
                        )}
                        {canWrite && (
                            <>
                                <ToolbarButton disabled={!single} onClick={() => single && setEditing(single)}>
                                    Editar Produto
                                </ToolbarButton>
                                <ToolbarButton onClick={() => setIsImportOpen(true)}>
                                    Importar
                                </ToolbarButton>
                                <ToolbarButton onClick={() => setEditing(null)}>
                                    + Adicionar Produto
                                </ToolbarButton>
                            </>
                        )}
                    </div>
                </div>
                <DataTable
                    table={table}
                    emptyMessage={isLoading
                        ? "Carregando produtos"
                        : error
                            ? `Não foi possível carregar os produtos: ${error.message}`
                            : lowStock ? "Nenhum produto no estoque mínimo." : debouncedSearch ? "Nenhum produto encontrado." : "Não há produtos cadastrados."}
                />
                <PaginationBar
                    page={pagination.pageIndex + 1}
                    totalPages={totalPages}
                    onPageChange={(next) => table.setPageIndex(next - 1)}
                    isFetching={isFetching && !isLoading}
                    summary={`${selected.length} selecionado(s) · ${total} produto(s)`}
                />
            </div>
            <ModalProductForm
                open={editing !== undefined}
                product={editing ?? null}
                isSaving={createProduct.isPending || updateProduct.isPending}
                onClose={() => setEditing(undefined)}
                onSave={handleSave}
            />
            <ModalImportProducts open={isImportOpen} onClose={() => setIsImportOpen(false)} />
            <ModalStockAdjust
                product={adjusting}
                isSaving={adjustStock.isPending}
                onClose={() => setAdjusting(null)}
                onSave={async (input) => { await adjustStock.mutateAsync({ id: adjusting!.id, data: input }) }}
            />
            <ModalStockHistory product={historyProduct} onClose={() => setHistory(null)} />
            <ModalConfirmDelete
                open={isDeleteOpen}
                title={deleteCount === 1 ? "Excluir produto" : `Excluir ${deleteCount} produtos`}
                description={`${deleteCount === 1 ? "O produto selecionado será excluído" : "Os produtos selecionados serão excluídos"} permanentemente. Vendas e entradas antigas continuam no histórico, com o nome do produto.`}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={handleDelete}
            />
        </>
    )
}