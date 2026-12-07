import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import type { CashMovementInput, CloseCashRegisterInput, OpenCashRegisterInput } from "@/_lib/schemas"
import { formatCurrency } from "@/_lib/format"
import { addCashMovement, closeCashRegister, getCurrentCashRegister, openCashRegister } from "@vysesystem/api-client"

export const cashRegistersQueryKey = ["cash-registers"] as const
const currentKey = [...cashRegistersQueryKey, "current"] as const

// Caixa aberto do usuário logado (null quando fechado)
export function useCurrentCashRegister(options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: currentKey,
        queryFn: getCurrentCashRegister,
        ...options,
    })
}

function useInvalidateCash() {
    const queryClient = useQueryClient()
    return () => queryClient.invalidateQueries({ queryKey: cashRegistersQueryKey })
}

export function useOpenCashRegister() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: (data: OpenCashRegisterInput) => openCashRegister(data),
        onSuccess: (register) => {
            toast.success(`Caixa #${register.number} aberto`)
            queryClient.setQueryData(currentKey, register)
            return queryClient.invalidateQueries({ queryKey: cashRegistersQueryKey })
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useCashMovement() {
    const invalidate = useInvalidateCash()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: CashMovementInput }) => addCashMovement(id, data),
        onSuccess: (movement) => {
            toast.success(`${movement.type === "WITHDRAWAL" ? "Sangria" : "Suprimento"} de ${formatCurrency(movement.amount)} registrado`)
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useCloseCashRegister() {
    const invalidate = useInvalidateCash()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: CloseCashRegisterInput }) => closeCashRegister(id, data),
        onSuccess: () => invalidate(),
        onError: (error) => toast.error(error.message),
    })
}