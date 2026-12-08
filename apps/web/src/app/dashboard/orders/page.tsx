"use client"

import * as React from "react"
import { useState } from "react"
import {
    ColumnDef,
    PaginationState,
    SortingState,
    VisibilityState,
    getCoreRowModel,
    useReactTable,
} from "@tanstack/react-table"
import { Sale, SaleStatus } from "@vysesystem/types"
import { useSales, useSalesStats } from "@/_hooks/use-sales"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import DataTable from "@/_components/RegisterUi/DataTable"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ModalSaleDetails, { saleStatusColors, saleStatusLabels } from "@/_components/OrdersUi/ModalSaleDetails"
import ModalSaleReturn from "@/_components/OrdersUi/ModalSaleReturn"
import { paymentMethodLabel } from "@/_lib/constants"
import { formatCurrency } from "@/_lib/format"

const NO_SALES: Sale[] = []
const PAGE_SIZE = 20

export default function Orders() {
    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
    const [search, setSearch] = useState("")
    const debouncedSearch = useDebouncedValue(search.trim())
    const [selected, setSelected] = useState<Sale | null>(null)
    const [returning, setReturning] = useState<Sale | null>(null)

    // Busca, ordenação e paginação no servidor; os totais vêm agregados do banco
    const { data: page, isLoading, isFetching, error } = useSales({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    })
    const { data: stats } = useSalesStats()
    const data = page?.items ?? NO_SALES
    const totalPages = page?.totalPages ?? 1

    React.useEffect(() => {
        if (pagination.pageIndex >= totalPages) setPagination(prev => ({ ...prev, pageIndex: totalPages - 1 }))
    }, [pagination.pageIndex, totalPages])

    function resetPage() {
        setPagination(prev => ({ ...prev, pageIndex: 0 }))
    }

    const formatDateTime = (date: Date) => {
        return new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }).format(date)
    }

    const columns: ColumnDef<Sale>[] = [
        {
            accessorKey: "number",
            header: "Pedido",
            cell: ({ getValue }) => `#${getValue() ?? "-"}`,
        },
        {
            accessorKey: "createdAt",
            header: "Data e Hora",
            cell: ({ getValue }) => formatDateTime(getValue() as Date),
        },
        {
            accessorKey: "customerName",
            header: "Cliente",
            cell: ({ getValue }) => getValue() || "Cliente Avulso",
        },
        {
            accessorKey: "cashierName",
            header: "Vendedor",
            cell: ({ getValue }) => getValue() || "-",
        },
        {
            accessorKey: "items",
            header: "Itens",
            enableSorting: false,
            cell: ({ getValue }) => {
                const items = getValue() as Sale['items']
                return items.length
            },
        },
        {
            accessorKey: "subtotal",
            header: "Subtotal",
            cell: ({ getValue }) => formatCurrency(getValue() as number),
        },
        {
            accessorKey: "discount",
            header: "Desconto",
            cell: ({ getValue }) => formatCurrency((getValue() as number | undefined) ?? 0),
        },
        {
            accessorKey: "total",
            header: "Total",
            cell: ({ row, getValue }) => (
                <>
                    {formatCurrency(getValue() as number)}
                    {row.original.refundedTotal > 0 && (
                        <span className="block text-[13px] text-[var(--sub-text)]">- {formatCurrency(row.original.refundedTotal)} devolvido</span>
                    )}
                </>
            ),
        },
        {
            accessorKey: "paymentMethod",
            header: "Pagamento",
            cell: ({ row, getValue }) => row.original.payments.length > 1
                ? `${paymentMethodLabel(getValue() as Sale["paymentMethod"])} +${row.original.payments.length - 1}`
                : paymentMethodLabel(getValue() as Sale["paymentMethod"]),
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ getValue }) => {
                const status = getValue() as SaleStatus
                return (
                    <span className={saleStatusColors[status]}>
                        {saleStatusLabels[status]}
                    </span>
                )
            },
        },
    ]

    const table = useReactTable({
        data,
        columns,
        state: {
            sorting,
            pagination,
            columnVisibility,
        },
        getRowId: (sale) => sale.id,
        manualPagination: true,
        manualSorting: true,
        manualFiltering: true,
        rowCount: page?.total ?? 0,
        enableMultiSort: false,
        getCoreRowModel: getCoreRowModel(),
        onSortingChange: (updater) => {
            setSorting(updater)
            resetPage()
        },
        onPaginationChange: setPagination,
        onColumnVisibilityChange: setColumnVisibility,
    })

    // Estatísticas de todas as vendas (vendas canceladas não entram no total)
    const totalSales = stats?.byStatus.COMPLETED.revenue ?? 0
    const completedSales = stats?.byStatus.COMPLETED.count ?? 0
    const pendingSales = stats?.byStatus.PENDING.count ?? 0

    return (
        <div className="w-full h-full flex flex-col space-y-[15px] p-[18px]">
            {/* Estatísticas */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-[var(--foreground)] p-4 rounded-[15px]">
                    <h3 className="text-[var(--sub-text)] text-sm">Total de Pedidos</h3>
                    <p className="text-2xl font-semibold">{stats?.count ?? 0}</p>
                </div>
                <div className="bg-[var(--foreground)] p-4 rounded-[15px]">
                    <h3 className="text-[var(--sub-text)] text-sm">Pedidos Concluídos</h3>
                    <p className="text-2xl font-semibold text-green-500">{completedSales}</p>
                </div>
                <div className="bg-[var(--foreground)] p-4 rounded-[15px]">
                    <h3 className="text-[var(--sub-text)] text-sm">Pedidos Pendentes</h3>
                    <p className="text-2xl font-semibold text-yellow-500">{pendingSales}</p>
                </div>
                <div className="bg-[var(--foreground)] p-4 rounded-[15px]">
                    <h3 className="text-[var(--sub-text)] text-sm">Total em Vendas</h3>
                    <p className="text-2xl font-semibold truncate">{formatCurrency(totalSales)}</p>
                </div>
            </div>
            {/* Filtros */}
            <div className="flex flex-row items-center justify-between">
                <div className="flex flex-row flex-wrap items-center gap-[15px]">
                    <SearchInput
                        placeholder="Pesquisar pedidos..."
                        title="Busca por cliente, vendedor ou número do pedido"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value)
                            resetPage()
                        }}
                    />
                    <button
                        onClick={() => {
                            setSearch("")
                            setSorting([])
                            resetPage()
                        }}
                        className="px-[15px] py-[5px] border-2 border-[var(--foreground)] rounded-[15px] hover:border-[var(--middleground)] transition-normal cursor-pointer whitespace-nowrap"
                    >
                        Limpar Filtros
                    </button>
                </div>
            </div>
            {/* Tabela */}
            <DataTable
                table={table}
                onRowClick={setSelected}
                rowLabel={(sale) => `Ver detalhes da venda #${sale.number ?? ""}`}
                emptyMessage={isLoading
                    ? "Carregando pedidos"
                    : error
                        ? `Não foi possível carregar os pedidos: ${error.message}`
                        : "Não há pedidos registrados."}
            />
            {/* Paginação */}
            <PaginationBar
                page={pagination.pageIndex + 1}
                totalPages={totalPages}
                onPageChange={(next) => table.setPageIndex(next - 1)}
                isFetching={isFetching && !isLoading}
                summary={`Mostrando ${data.length} de ${page?.total ?? 0} pedido(s)`}
            />
            <ModalSaleDetails
                sale={returning ? null : selected}
                onClose={() => setSelected(null)}
                onReturn={(sale) => setReturning(sale)}
                onChanged={(sale) => setSelected(sale)}
            />
            <ModalSaleReturn
                sale={returning}
                onClose={() => setReturning(null)}
                onReturned={(sale) => {
                    setReturning(null)
                    setSelected(sale)
                }}
            />
        </div>
    )
}