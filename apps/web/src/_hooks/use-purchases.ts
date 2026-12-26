import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import { cancelPurchase, createPurchase, getPurchases, type PurchaseListParams } from "@vysesystem/api-client"
import { fiscalQueryKey } from "@/_hooks/use-fiscal"

export const purchasesQueryKey = ["purchases"] as const

export function usePurchases(params: PurchaseListParams = {}) {
    return useQuery({
        queryKey: [...purchasesQueryKey, params],
        queryFn: () => getPurchases(params),
        placeholderData: keepPreviousData,
    })
}

// Entradas mexem no estoque e no custo dos produtos
function useInvalidatePurchases() {
    const queryClient = useQueryClient()
    return () => Promise.all([
        queryClient.invalidateQueries({ queryKey: purchasesQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["stock-movements"] }),
        queryClient.invalidateQueries({ queryKey: fiscalQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["finance"] }),
    ])
}

export function useCreatePurchase() {
    const invalidate = useInvalidatePurchases()

    return useMutation({
        mutationFn: createPurchase,
        onSuccess: (purchase) => {
            toast.success(`Entrada #${purchase.number} registrada`)
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useCancelPurchase() {
    const invalidate = useInvalidatePurchases()

    return useMutation({
        mutationFn: cancelPurchase,
        onSuccess: (purchase) => {
            toast.success(`Entrada #${purchase.number} cancelada`)
            return invalidate()
        },
        onError: (error) => toast.error(error.message),
    })
}