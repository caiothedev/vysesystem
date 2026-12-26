import { expect, test } from "@playwright/test"
import { addProduct, finishSale } from "./helpers"

// Sem FISCAL_PROVIDER, a emissão usa o provedor simulado (sempre em homologação)
test("emite a NFC-e no fim da venda, mostra a nota em Pedidos e a cancela com justificativa", async ({ page }) => {
    await page.goto("/dashboard")
    await addProduct(page, "Chocolate Amargo 70%", 2, "Chocolate")
    await page.getByRole("radio", { name: "PIX" }).click()
    const success = await finishSale(page)
    const saleNumber = (await success.getByText(/Venda nº \d+/).textContent())!.match(/\d+/)![0]

    await success.getByRole("button", { name: "Emitir NFC-e" }).click()
    await expect(success.getByText("Autorizada", { exact: true })).toBeVisible()
    await expect(success.getByText("Ambiente de homologação: nota sem valor fiscal")).toBeVisible()
    // Chave de acesso: 44 dígitos em grupos de 4
    await expect(success.getByText(/^(\d{4} ){10}\d{4}$/)).toBeVisible()
    await expect(success.getByRole("button", { name: "Emitir NFC-e" })).toHaveCount(0)
    await success.getByRole("button", { name: "Nova venda" }).click()

    await page.goto("/dashboard/orders")
    await page.getByRole("row", { name: `Ver detalhes da venda #${saleNumber}` }).click()
    const details = page.getByRole("dialog", { name: `Venda #${saleNumber}` })
    await expect(details.getByText("Autorizada", { exact: true })).toBeVisible()

    await details.getByRole("button", { name: "Cancelar NFC-e" }).click()
    const justification = details.getByLabel(/Justificativa do cancelamento/)
    await justification.fill("curta")
    await details.getByRole("button", { name: "Cancelar NFC-e" }).click()
    await expect(details.getByRole("alert")).toBeVisible()
    await justification.fill("Cliente desistiu da compra no balcão")
    await details.getByRole("button", { name: "Cancelar NFC-e" }).click()
    await expect(details.getByText("Cliente desistiu da compra no balcão")).toBeVisible()
    await expect(details.getByText("Cancelada", { exact: true })).toBeVisible()
})

test("avisa quais dados fiscais faltam antes de emitir", async ({ page }) => {
    // Produto sem NCM: a API lista o que falta em vez de enviar a nota
    const created = await page.request.post("/api/products", { data: { name: "Produto sem NCM", finalPrice: 5, unitCost: 2, quantityInStock: 10 } })
    expect(created.ok()).toBeTruthy()

    await page.goto("/dashboard")
    await addProduct(page, "Produto sem NCM", 1)
    await page.getByRole("radio", { name: "PIX" }).click()
    const success = await finishSale(page)
    await success.getByRole("button", { name: "Emitir NFC-e" }).click()
    await expect(page.getByText(/NCM/).first()).toBeVisible()
    await expect(success.getByText("Autorizada", { exact: true })).toHaveCount(0)
})
