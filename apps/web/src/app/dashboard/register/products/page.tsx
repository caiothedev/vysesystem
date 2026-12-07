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
import type { ProductInput } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"
import { useAdjustStock, useCreateProduct, useDeleteProducts, useProducts, useUpdateProduct } from "@/_hooks/use-products"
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
import ModalStockAdjust from "@/_components/ProductsUi/ModalStockAdjust"
import ModalStockHistory from "@/_components/ProductsUi/ModalStockHistory"

const NO_PRODUCTS: Product[] = []
const PAGE_SIZE = 20
// Abaixo disso o estoque aparece em amarelo
const LOW_STOCK = 15

function stockClass(quantity: number) {
    if (quantity === 0) return "text-red-400"
    if (quantity < LOW_STOCK) return "text-yellow-500"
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
    { accessorKey: "name", header: "Nome" },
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
        cell: ({ getValue }) => {
            const quantity = getValue() as number
            return <span className={stockClass(quantity)}>{quantity} un</span>
        },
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
    const debouncedSearch = useDebouncedValue(search.trim())

    // Busca (código exato ou nome), ordenação e paginação no servidor
    const { data: page, isLoading, isFetching, error } = useProducts({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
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
                    <div className="flex flex-row items-center gap-[15px]">
                        <SearchInput
                            placeholder="Código ou nome..."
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
                            : debouncedSearch ? "Nenhum produto encontrado." : "Não há produtos cadastrados."}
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