import { useMutation, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import type { CancelInvoiceInput } from "@vysesystem/schemas"
import { cancelInvoice, emitInvoice, syncInvoice } from "@vysesystem/api-client"
import { salesQueryKey } from "@/_hooks/use-sales"

// A NFC-e vem junto com a venda (sale.invoice): toda ação recarrega as consultas de vendas

function useInvoiceMutation<TArgs>(mutationFn: (args: TArgs) => ReturnType<typeof emitInvoice>) {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: salesQueryKey }),
        onError: (error) => toast.error(error.message),
    })
}

export function useEmitInvoice() {
    return useInvoiceMutation((saleId: string) => emitInvoice(saleId))
}

export function useSyncInvoice() {
    return useInvoiceMutation((saleId: string) => syncInvoice(saleId))
}

export function useCancelInvoice() {
    return useInvoiceMutation(({ saleId, data }: { saleId: string, data: CancelInvoiceInput }) => cancelInvoice(saleId, data))
}