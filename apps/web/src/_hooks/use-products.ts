import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import toast from "react-hot-toast"
import { formatQuantity, type ProductInput, type StockAdjustmentInput } from "@/_lib/schemas"
import { adjustStock, createProduct, deleteProduct, getProducts, getStockMovements, importProducts, updateProduct, type ProductListParams, type StockMovementListParams } from "@vysesystem/api-client"

export const productsQueryKey = ["products"] as const
export const stockMovementsQueryKey = ["stock-movements"] as const

export function useProducts(params: ProductListParams = {}, options: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: [...productsQueryKey, params],
        queryFn: () => getProducts(params),
        placeholderData: keepPreviousData,
        ...options,
    })
}

// Quantos produtos estão no estoque mínimo ou abaixo dele (alerta do menu e da tela de produtos)
export function useLowStockCount(): number {
    return useProducts({ lowStock: true, pageSize: 1 }).data?.total ?? 0
}

// Conferência e importação de CSV ou XML de NF-e. A nota também mexe em entradas, fornecedores e contas a pagar
export function useImportProducts() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: importProducts,
        onSuccess: (result) => result.committed
            ? Promise.all([productsQueryKey, stockMovementsQueryKey, ["purchases"], ["suppliers"], ["finance"], ["sales"]].map(queryKey => queryClient.invalidateQueries({ queryKey })))
            : undefined,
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
            toast.success(`Estoque de ${product.name}: ${formatQuantity(product.quantityInStock, product.unit)}`)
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