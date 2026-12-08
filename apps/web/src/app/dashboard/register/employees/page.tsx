"use client"

import { useEffect, useMemo, useState } from "react"
import {
    ColumnDef,
    PaginationState,
    RowSelectionState,
    SortingState,
    getCoreRowModel,
    useReactTable,
} from "@tanstack/react-table"
import { Employee, WorkShift } from "@vysesystem/types"
import type { EmployeeInput } from "@/_lib/schemas"
import { workShifts } from "@/_lib/constants"
import { formatCurrency, formatDate } from "@/_lib/format"
import { useCreateEmployee, useDeleteEmployees, useEmployees, useUpdateEmployee } from "@/_hooks/use-employees"
import { useDebouncedValue } from "@/_hooks/use-debounced-value"
import { useCan } from "@/_hooks/use-permission"

import CheckboxInput from "@/_components/RegisterUi/CheckboxInput"
import { SearchInput } from "@/_components/RegisterUi/SearchInput"
import Combobox from "@/_components/RegisterUi/Combobox"
import ClearFiltersButton from "@/_components/RegisterUi/ClearFiltersButton"
import PaginationBar from "@/_components/RegisterUi/PaginationBar"
import ToolbarButton from "@/_components/RegisterUi/ToolbarButton"
import DataTable from "@/_components/RegisterUi/DataTable"
import ModalConfirmDelete from "@/_components/Modals/ModalConfirmDelete"
import ModalEmployeeForm from "@/_components/EmployeesUi/ModalEmployeeForm"

const NO_EMPLOYEES: Employee[] = []
const PAGE_SIZE = 20

function shiftLabel(shift: WorkShift | undefined) {
    return workShifts.find(item => item.value === shift)?.label ?? "-"
}

// A coluna de salário só existe para quem pode vê-lo (a API nem envia o valor aos demais)
function buildColumns(showSalary: boolean): ColumnDef<Employee>[] {
    return [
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
        { accessorKey: "role", header: "Cargo" },
        { accessorKey: "email", header: "E-mail" },
        { accessorKey: "phone", header: "Telefone", enableSorting: false, cell: ({ getValue }) => (getValue() as string) || "-" },
        {
            accessorKey: "workShift",
            header: "Turno",
            cell: ({ getValue }) => shiftLabel(getValue() as WorkShift | undefined),
        },
        {
            accessorKey: "hireDate",
            header: "Admissão",
            cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDate(getValue() as Date)}</span>,
        },
        ...(showSalary ? [{
            accessorKey: "salary",
            header: "Salário",
            cell: ({ getValue }) => <span className="whitespace-nowrap">{formatCurrency(getValue() as number)}</span>,
        } satisfies ColumnDef<Employee>] : []),
    ]
}

export default function Employees() {
    const canWrite = useCan("employees.write")
    const showSalary = useCan("employees.salary")
    const columns = useMemo(() => buildColumns(showSalary), [showSalary])

    const [sorting, setSorting] = useState<SortingState>([])
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE })
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
    const [search, setSearch] = useState("")
    const [selectedShift, setSelectedShift] = useState("")
    const debouncedSearch = useDebouncedValue(search.trim())

    // Busca (nome, e-mail ou cargo), filtro por turno, ordenação e paginação no servidor
    const { data: page, isLoading, isFetching, error } = useEmployees({
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
        q: debouncedSearch,
        workShift: (selectedShift || undefined) as WorkShift | undefined,
        sortBy: sorting[0]?.id,
        order: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    })
    const data = page?.items ?? NO_EMPLOYEES
    const total = page?.total ?? 0
    const totalPages = page?.totalPages ?? 1

    const createEmployee = useCreateEmployee()
    const updateEmployee = useUpdateEmployee()
    const deleteEmployees = useDeleteEmployees()

    // undefined: fechado; null: novo colaborador; Employee: edição
    const [editing, setEditing] = useState<Employee | null | undefined>(undefined)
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
        getRowId: (employee) => employee.id,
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

    async function handleSave(input: EmployeeInput) {
        if (editing) await updateEmployee.mutateAsync({ id: editing.id, data: input })
        else await createEmployee.mutateAsync(input)
    }

    async function handleDelete() {
        try {
            await deleteEmployees.mutateAsync(selected.map(employee => employee.id))
        } catch {
            // O erro já foi exibido ao usuário; a lista é recarregada de qualquer forma
        }
        setRowSelection({})
        setIsDeleteOpen(false)
    }

    const isFiltered = debouncedSearch !== "" || selectedShift !== ""

    return (
        <>
            <div className="w-full h-full flex flex-col space-y-[15px] p-[18px]">
                <div className="flex flex-row flex-wrap items-center justify-between gap-[15px]">
                    <div className="flex flex-row items-center gap-[15px]">
                        <SearchInput
                            placeholder="Nome, e-mail ou cargo..."
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value)
                                resetPage()
                            }}
                        />
                        <Combobox
                            items={workShifts}
                            entity="turno"
                            translatedEntity="turno"
                            placeholder="Turno"
                            value={selectedShift}
                            onValueChange={(value) => {
                                setSelectedShift(value)
                                resetPage()
                            }}
                        />
                        <ClearFiltersButton
                            onClear={() => {
                                setSearch("")
                                setSelectedShift("")
                                setSorting([])
                                resetPage()
                            }}
                        />
                    </div>
                    {canWrite && (
                        <div className="flex flex-row flex-wrap items-center gap-2">
                            <ToolbarButton danger disabled={selected.length === 0 || deleteEmployees.isPending} onClick={() => { setDeleteCount(selected.length); setIsDeleteOpen(true) }}>
                                Excluir
                            </ToolbarButton>
                            <ToolbarButton disabled={!single} onClick={() => single && setEditing(single)}>
                                Editar Colaborador
                            </ToolbarButton>
                            <ToolbarButton onClick={() => setEditing(null)}>
                                + Adicionar Colaborador
                            </ToolbarButton>
                        </div>
                    )}
                </div>
                <DataTable
                    table={table}
                    emptyMessage={isLoading
                        ? "Carregando colaboradores"
                        : error
                            ? `Não foi possível carregar os colaboradores: ${error.message}`
                            : isFiltered ? "Nenhum colaborador encontrado." : "Não há colaboradores cadastrados."}
                />
                <PaginationBar
                    page={pagination.pageIndex + 1}
                    totalPages={totalPages}
                    onPageChange={(next) => table.setPageIndex(next - 1)}
                    isFetching={isFetching && !isLoading}
                    summary={`${selected.length} selecionado(s) · ${total} colaborador(es)`}
                />
            </div>
            <ModalEmployeeForm
                open={editing !== undefined}
                employee={editing ?? null}
                isSaving={createEmployee.isPending || updateEmployee.isPending}
                onClose={() => setEditing(undefined)}
                onSave={handleSave}
            />
            <ModalConfirmDelete
                open={isDeleteOpen}
                title={deleteCount === 1 ? "Excluir colaborador" : `Excluir ${deleteCount} colaboradores`}
                description={`${deleteCount === 1 ? "O colaborador selecionado será excluído" : "Os colaboradores selecionados serão excluídos"} permanentemente. As vendas em que ele foi o vendedor continuam no histórico.`}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={handleDelete}
            />
        </>
    )
}