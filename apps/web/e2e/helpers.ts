import { expect, type Page } from "@playwright/test"

// Lança um produto no pedido pela busca do caixa
export async function addProduct(page: Page, name: string, quantity: number, search = name) {
    await page.getByPlaceholder("Ex.: 3 ou Refrigerante").fill(search)
    await page.getByRole("option", { name }).click()
    await page.getByLabel("Quantidade").fill(String(quantity))
    await page.getByRole("button", { name: "+ Adicionar" }).click()
    await expect(page.getByRole("button", { name: `Remover ${name}` })).toBeVisible()
}

// Finaliza o pedido e devolve o diálogo "Venda concluída"
export async function finishSale(page: Page) {
    await page.getByRole("button", { name: /Finalizar venda/ }).click()
    const success = page.getByRole("dialog").filter({ hasText: "Venda concluída" })
    await expect(success).toBeVisible()
    return success
}
