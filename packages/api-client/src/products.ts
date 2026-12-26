import { ListParams, Paginated, Product, ProductImportResult } from "@vysesystem/types"
import type { ImportProductsInput, ProductInput, StockAdjustmentInput } from "@vysesystem/schemas"
import { request } from "./http"
import { mapPage, toQuery } from "./query"

function reviveProduct(product: Product): Product {
    return { ...product, createdAt: new Date(product.createdAt) }
}

export type ProductListParams = ListParams & {
    // Só produtos no estoque mínimo ou abaixo dele
    lowStock?: boolean
}

// q casa o código ou o código de barras exato (que vem primeiro na lista) ou parte do nome
export async function getProducts(params: ProductListParams = {}) {
    const page = await request<Paginated<Product>>(`/api/products${toQuery(params)}`)
    return mapPage(page, reviveProduct)
}

export async function createProduct(product: ProductInput) {
    return reviveProduct(await request<Product>("/api/products", {
        method: "POST",
        body: JSON.stringify(product),
    }))
}

export async function updateProduct(id: string, data: Partial<ProductInput>) {
    return reviveProduct(await request<Product>(`/api/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    }))
}

export function deleteProduct(id: string) {
    return request<null>(`/api/products/${id}`, { method: "DELETE" })
}

export async function adjustStock(id: string, data: StockAdjustmentInput) {
    return reviveProduct(await request<Product>(`/api/products/${id}/stock`, {
        method: "POST",
        body: JSON.stringify(data),
    }))
}

// Confere (commit: false) ou grava produtos de um CSV ou do XML de uma NF-e
export function importProducts(data: ImportProductsInput) {
    return request<ProductImportResult>("/api/products/import", {
        method: "POST",
        body: JSON.stringify(data),
    })
}
