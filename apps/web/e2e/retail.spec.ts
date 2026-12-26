import { expect, test } from "@playwright/test"
import { addProduct, finishSale } from "./helpers"

test("importa produtos por CSV, vende por peso no fiado e recebe a conta", async ({ page }) => {
    const client = await page.request.post("/api/clients", { data: { name: "Marta Fiado", email: "marta@exemplo.com", creditLimit: 50 } })
    expect(client.ok()).toBeTruthy()

    await page.goto("/dashboard/register/products")
    await page.getByRole("button", { name: "Importar" }).first().click()
    const importDialog = page.getByRole("dialog", { name: "Importar Produtos" })
    await importDialog.getByLabel("Arquivo de produtos").setInputFiles({
        name: "produtos.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("Nome;Código de barras;Unidade;Preço de venda;Custo;Estoque;Estoque mínimo\nQueijo Minas E2E;7891000100103;KG;40,00;25,00;10;2\nLinha com erro;123;UN;1;1;1;0"),
    })
    await expect(importDialog.getByText("1 com erro", { exact: false })).toBeVisible()
    await importDialog.getByRole("button", { name: "Importar 1 produto" }).click()
    await expect(importDialog).toBeHidden()

    // Bipa o código de barras e vende 0,35 kg: R$ 14,00
    await page.goto("/dashboard")
    await addProduct(page, "Queijo Minas E2E", 0.35, "7891000100103")
    await page.getByRole("radio", { name: "Fiado" }).click()
    await page.getByPlaceholder(/digite para buscar/i).fill("Marta")
    await page.getByRole("option", { name: /Marta Fiado/ }).click()
    const success = await finishSale(page)
    await expect(success.getByText("R$ 14,00").first()).toBeVisible()
    await success.getByRole("button", { name: "Nova venda" }).click()

    await page.goto("/dashboard/finance")
    await page.getByRole("row").filter({ hasText: "Marta Fiado" }).click()
    const entry = page.getByRole("dialog").filter({ hasText: "Restante" })
    await entry.getByLabel("Valor recebido (R$)").fill("4,00")
    await entry.getByLabel("Forma").selectOption("PIX")
    await entry.getByRole("button", { name: "Receber" }).click()
    await expect(entry.getByText(/R\$\s4,00 · PIX/)).toBeVisible()
    await expect(entry.getByText(/R\$\s10,00/).first()).toBeVisible()
})

test("a empresa limita o desconto que o caixa pode dar", async ({ page }) => {
    const limit = (maxDiscountPercent: number) => page.request.patch("/api/company", { data: { maxDiscountPercent } })
    expect((await limit(60)).status()).toBe(400)
    expect((await limit(10)).ok()).toBeTruthy()

    try {
        await page.goto("/dashboard")
        await addProduct(page, "Chocolate Amargo 70%", 4, "Chocolate")
        const discount = page.getByLabel(/Desconto \(R\$\)/)
        await discount.fill("5.01")
        await expect(page.getByRole("button", { name: /Finalizar venda/ })).toBeDisabled()
        await discount.fill("5")
        await page.getByRole("radio", { name: "PIX" }).click()
        const success = await finishSale(page)
        await expect(success.getByText(/R\$\s45,00/).first()).toBeVisible()
    } finally {
        await limit(50)
    }
})

test("robots.txt, sitemap.xml e imagem social são públicos", async ({ playwright, baseURL }) => {
    const anonymous = await playwright.request.newContext({ baseURL })
    expect(await (await anonymous.get("/robots.txt")).text()).toContain("Sitemap: https://vysesystem.com/sitemap.xml")
    expect(await (await anonymous.get("/sitemap.xml")).text()).toContain("<loc>https://vysesystem.com/why</loc>")
    expect((await anonymous.get("/ogimage.png")).headers()["content-type"]).toBe("image/png")
    await anonymous.dispose()
})
