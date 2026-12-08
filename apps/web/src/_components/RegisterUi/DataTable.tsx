"use client"

import { flexRender, type Table } from "@tanstack/react-table"
import { cn } from "@/_lib/utils"

interface DataTableProps<T> {
    table: Table<T>
    // Mensagem quando não há linhas (carregando, erro ou lista vazia)
    emptyMessage: string
    // Clique na linha (ex.: abrir detalhes); a coluna "select" não dispara
    onRowClick?: (row: T) => void
    rowLabel?: (row: T) => string
}

// Tabela das telas de listagem: cabeçalhos que ordenam, coluna de seleção centralizada e estado vazio
export default function DataTable<T>({ table, emptyMessage, onRowClick, rowLabel }: DataTableProps<T>) {
    const columnCount = table.getVisibleLeafColumns().length

    return (
        <div className="relative w-full overflow-x-auto">
            <table className="w-full">
                <thead>
                    {table.getHeaderGroups().map(headerGroup => (
                        <tr key={headerGroup.id}>
                            {headerGroup.headers.map(header => {
                                const isSelect = header.column.id === "select"
                                const sorted = header.column.getIsSorted()
                                return (
                                    <th key={header.id} className={cn("p-2 whitespace-nowrap", isSelect ? "text-center" : "text-left")}>
                                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                            <button
                                                type="button"
                                                onClick={header.column.getToggleSortingHandler()}
                                                className="flex items-center gap-2 w-full justify-start cursor-pointer"
                                            >
                                                {flexRender(header.column.columnDef.header, header.getContext())}
                                                {sorted === "asc" ? "↑" : sorted === "desc" ? "↓" : null}
                                            </button>
                                        ) : (
                                            <div className={cn("flex items-center", isSelect && "justify-center")}>
                                                {flexRender(header.column.columnDef.header, header.getContext())}
                                            </div>
                                        )}
                                    </th>
                                )
                            })}
                        </tr>
                    ))}
                </thead>
                <tbody>
                    {table.getRowModel().rows.length === 0 ? (
                        <tr>
                            <td colSpan={columnCount} className="py-4 text-[var(--sub-text)]">
                                {/* Presa à esquerda e no máximo da largura da tela: a mensagem não some quando a tabela é mais larga */}
                                <div className="sticky left-0 max-w-[calc(100vw-36px)] text-center">{emptyMessage}</div>
                            </td>
                        </tr>
                    ) : (
                        table.getRowModel().rows.map(row => (
                            <tr
                                key={row.id}
                                tabIndex={onRowClick ? 0 : undefined}
                                aria-label={onRowClick && rowLabel ? rowLabel(row.original) : undefined}
                                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                                onKeyDown={onRowClick ? (e) => {
                                    if (e.target !== e.currentTarget) return
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault()
                                        onRowClick(row.original)
                                    }
                                } : undefined}
                                className={cn(onRowClick && "cursor-pointer outline-none hover:bg-[var(--second-background)] focus-visible:bg-[var(--second-background)] transition-fast")}
                            >
                                {row.getVisibleCells().map(cell => (
                                    <td
                                        key={cell.id}
                                        onClick={cell.column.id === "select" ? (e) => e.stopPropagation() : undefined}
                                        className={cn("p-2 whitespace-nowrap border-t-2 border-[var(--foreground)]", cell.column.id === "select" && "text-center")}
                                    >
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </td>
                                ))}
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    )
}