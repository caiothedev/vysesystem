"use client"

import { useEffect } from "react"
import { Employee, WorkShift } from "@vysesystem/types"
import { employeeSchema, type EmployeeInput } from "@/_lib/schemas"
import { workShifts } from "@/_lib/constants"
import { toDateInputValue } from "@/_lib/format"
import { toNumber, useEntityForm } from "@/_hooks/use-entity-form"
import FormField, { fieldClass } from "@/_components/Modals/FormField"
import Modal, { modalPrimaryButton, modalSecondaryButton } from "@/_components/Modals/Modal"

interface Props {
    open: boolean
    // null: novo colaborador; senão, edição
    employee: Employee | null
    isSaving: boolean
    onClose: () => void
    onSave: (input: EmployeeInput) => Promise<void>
}

type EmployeeForm = {
    name: string
    role: string
    email: string
    phone: string
    salary: string
    hireDate: string
    workShift: string
}

function emptyForm(): EmployeeForm {
    // Admissão sugerida: hoje
    return { name: "", role: "", email: "", phone: "", salary: "", hireDate: toDateInputValue(new Date()), workShift: "" }
}

function toForm(employee: Employee | null): EmployeeForm {
    if (!employee) return emptyForm()
    return {
        name: employee.name,
        role: employee.role,
        email: employee.email,
        phone: employee.phone ?? "",
        salary: employee.salary === undefined ? "" : String(employee.salary),
        hireDate: toDateInputValue(employee.hireDate),
        workShift: employee.workShift ?? "",
    }
}

// Cadastro e edição de colaborador. "Sem turno" envia null, o que apaga o turno na edição
export default function ModalEmployeeForm({ open, employee, isSaving, onClose, onSave }: Props) {
    const isEditing = employee !== null
    const { errors, field, validate, reset } = useEntityForm({
        schema: employeeSchema,
        initialValues: emptyForm(),
        toInput: (form: EmployeeForm): EmployeeInput => ({
            name: form.name,
            role: form.role,
            email: form.email,
            phone: form.phone,
            salary: toNumber(form.salary) as number,
            hireDate: form.hireDate,
            workShift: (form.workShift || null) as WorkShift | null,
        }),
    })

    useEffect(() => {
        if (open) reset(toForm(employee))
    }, [open, employee, reset])

    async function submit(e: React.FormEvent) {
        e.preventDefault()
        if (isSaving) return
        const input = validate()
        if (!input) return

        try {
            await onSave(input)
            onClose()
        } catch {
            // O erro já foi exibido ao usuário; o modal continua aberto para nova tentativa
        }
    }

    return (
        <Modal open={open} title={isEditing ? "Editar Colaborador" : "Adicionar Colaborador"} onClose={onClose} locked={isSaving} className="max-w-lg">
            <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <div className="grid grid-cols-2 gap-3">
                    <FormField label="Nome" error={errors.name}>
                        <input {...field("name")} autoFocus className={fieldClass} />
                    </FormField>
                    <FormField label="Cargo" error={errors.role}>
                        <input {...field("role")} placeholder="Ex.: Vendedor" className={fieldClass} />
                    </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <FormField label="E-mail" error={errors.email}>
                        <input {...field("email")} type="email" className={fieldClass} />
                    </FormField>
                    <FormField label="Telefone (opcional)" error={errors.phone}>
                        <input {...field("phone")} type="tel" className={fieldClass} />
                    </FormField>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <FormField label="Salário (R$)" error={errors.salary}>
                        <input {...field("salary")} inputMode="decimal" placeholder="0,00" className={fieldClass} />
                    </FormField>
                    <FormField label="Admissão" error={errors.hireDate}>
                        <input {...field("hireDate")} type="date" className={fieldClass} />
                    </FormField>
                    <FormField label="Turno" error={errors.workShift} className="col-span-2 sm:col-span-1">
                        <select {...field("workShift")} className={fieldClass}>
                            <option value="" className="bg-[var(--background)]">Sem turno</option>
                            {workShifts.map(shift => (
                                <option key={shift.value} value={shift.value} className="bg-[var(--background)]">{shift.label}</option>
                            ))}
                        </select>
                    </FormField>
                </div>
                <div className="flex justify-end gap-3 pt-3">
                    <button type="button" onClick={onClose} disabled={isSaving} className={modalSecondaryButton}>Cancelar</button>
                    <button type="submit" disabled={isSaving} className={modalPrimaryButton}>{isSaving ? "Salvando" : "Salvar"}</button>
                </div>
            </form>
        </Modal>
    )
}