import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ListParams } from "@vysesystem/types"
import toast from "react-hot-toast"
import type { ProductInput, StockAdjustmentInput } from "@/_lib/schemas"
import { adjustStock, createProduct, deleteProduct, getProducts, getStockMovements, updateProduct, type StockMovementListParams } from "@vysesystem/api-client"

export const productsQueryKey = ["products"] as const
export const stockMovementsQueryKey = ["stock-movements"] as const

export function useProducts(params: ListParams = {}, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...productsQueryKey, params],
        queryFn: () => getProducts(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}

export function useCreateProduct() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: createProduct,
        onSuccess: () => {
            toast.success("Produto adicionado")
            return queryClient.invalidateQueries({ queryKey: productsQueryKey })
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useUpdateProduct() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: Partial<ProductInput> }) => updateProduct(id, data),
        onSuccess: () => {
            toast.success("Produto atualizado")
            return Promise.all([
                queryClient.invalidateQueries({ queryKey: productsQueryKey }),
                queryClient.invalidateQueries({ queryKey: stockMovementsQueryKey }),
            ])
        },
        onError: (error) => toast.error(error.message),
    })
}

// Exclui vários registros de uma vez (as linhas selecionadas na tabela)
export function useDeleteProducts() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: (ids: string[]) => Promise.all(ids.map(deleteProduct)),
        onSuccess: (_data, ids) => {
            toast.success(ids.length === 1 ? "Produto excluído" : `${ids.length} produtos excluídos`)
        },
        onError: (error) => toast.error(error.message),
        // Recarrega mesmo se só parte das exclusões falhar; as vendas ligadas ao registro perdem o vínculo
        onSettled: () => Promise.all([
            queryClient.invalidateQueries({ queryKey: productsQueryKey }),
            queryClient.invalidateQueries({ queryKey: ["sales"] }),
        ]),
    })
}
// Entrada ou saída manual de estoque, com motivo
export function useAdjustStock() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: ({ id, data }: { id: string, data: StockAdjustmentInput }) => adjustStock(id, data),
        onSuccess: (product) => {
            toast.success(`Estoque de ${product.name}: ${product.quantityInStock} un`)
            return Promise.all([
                queryClient.invalidateQueries({ queryKey: productsQueryKey }),
                queryClient.invalidateQueries({ queryKey: stockMovementsQueryKey }),
            ])
        },
        onError: (error) => toast.error(error.message),
    })
}

export function useStockMovements(params: StockMovementListParams, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...stockMovementsQueryKey, params],
        queryFn: () => getStockMovements(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}