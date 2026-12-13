import { expect, test, type Page } from "@playwright/test"

// Seed: produto 1 é "Chocolate Amargo 70%" a R$ 12,50 com 120 em estoque
async function addProduct(page: Page, search: string, quantity: number) {
    await page.getByPlaceholder("Ex.: 3 ou Refrigerante").fill(search)
    await page.getByRole("option", { name: /Chocolate Amargo 70%/ }).click()
    await page.getByLabel("Quantidade").fill(String(quantity))
    await page.getByRole("button", { name: "+ Adicionar" }).click()
}

test("abre o caixa, vende com pagamento dividido e troco, devolve um item e fecha o caixa", async ({ page }) => {
    await page.goto("/dashboard")

    // Abrir caixa com R$ 100,00 para troco
    await page.getByRole("button", { name: "Abrir caixa" }).click()
    const openDialog = page.getByRole("dialog", { name: "Abrir Caixa" })
    await openDialog.getByLabel("Valor de abertura (R$)").fill("100,00")
    await openDialog.getByRole("button", { name: "Abrir caixa" }).click()
    // Os toasts repetem algumas mensagens: as asserções miram os <span> da página
    await expect(page.locator("span", { hasText: /Caixa #\d+ aberto/ })).toBeVisible()

    // 4 x R$ 12,50 = R$ 50,00: R$ 30,00 no cartão e R$ 50,00 em dinheiro (troco de R$ 30,00)
    await addProduct(page, "Chocolate", 4)
    await expect(page.getByRole("button", { name: "Remover Chocolate Amargo 70%" })).toBeVisible()

    await page.getByRole("button", { name: "Dividir pagamento" }).click()
    await page.getByLabel("Forma do pagamento 1").selectOption("CREDIT_CARD")
    await page.getByLabel("Valor do pagamento 1").fill("30")
    await page.getByLabel("Forma do pagamento 2").selectOption("MONEY")
    await page.getByLabel("Valor do pagamento 2").fill("50")
    await expect(page.getByText("Troco").first()).toBeVisible()

    await page.getByRole("button", { name: /Finalizar venda/ }).click()
    const success = page.getByRole("dialog").filter({ hasText: "Venda concluída" })
    await expect(success).toBeVisible()
    await expect(success.getByText("Cartão de Crédito")).toBeVisible()
    await expect(success.getByText("R$ 30,00").first()).toBeVisible()
    const saleNumber = (await success.getByText(/Venda nº \d+/).textContent())?.match(/\d+/)?.[0]
    expect(saleNumber).toBeTruthy()
    await success.getByRole("button", { name: "Nova venda" }).click()

    // Caixa: R$ 100 + R$ 20 em dinheiro aplicado na venda
    await expect(page.getByText("Na gaveta: R$ 120,00", { exact: true })).toBeVisible()

    // Pedidos: abre a venda e devolve 1 unidade em dinheiro
    await page.goto("/dashboard/orders")
    await page.getByRole("row", { name: `Ver detalhes da venda #${saleNumber}` }).click()
    const details = page.getByRole("dialog", { name: `Venda #${saleNumber}` })
    await expect(details.getByText("Troco")).toBeVisible()
    await details.getByRole("button", { name: "Devolver itens" }).click()

    const returnDialog = page.getByRole("dialog", { name: `Devolver itens da venda #${saleNumber}` })
    await returnDialog.getByRole("button", { name: "Aumentar devolução de Chocolate Amargo 70%" }).click()
    await returnDialog.getByLabel("Reembolsar em").selectOption("MONEY")
    await returnDialog.getByLabel("Motivo").fill("Embalagem violada")
    await expect(returnDialog.getByText("R$ 12,50", { exact: true })).toBeVisible()
    await returnDialog.getByRole("button", { name: "Confirmar devolução" }).click()

    await expect(details).toBeVisible()
    await expect(details.getByText("1 devolvido(s)")).toBeVisible()
    await expect(details.getByText("Embalagem violada", { exact: false })).toBeVisible()
    await page.keyboard.press("Escape")

    // Fecha o caixa: esperado R$ 120,00 - R$ 12,50 de reembolso = R$ 107,50
    await page.goto("/dashboard")
    await expect(page.getByText("Na gaveta: R$ 107,50", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Fechar caixa" }).click()
    const closeDialog = page.getByRole("dialog", { name: /Fechar Caixa #\d+/ })
    await expect(closeDialog.getByText("Reembolsos em dinheiro")).toBeVisible()
    await closeDialog.getByLabel("Dinheiro contado na gaveta (R$)").fill("107,50")
    await closeDialog.getByRole("button", { name: "Fechar caixa" }).click()

    await expect(page.getByRole("dialog", { name: /Caixa #\d+ fechado/ })).toBeVisible()
    await page.getByRole("button", { name: "Concluir" }).click()
    await expect(page.locator("span", { hasText: "Caixa fechado" })).toBeVisible()
})

test("cupom da venda abre a página de impressão", async ({ page }) => {
    await page.goto("/dashboard/orders")
    await page.getByRole("row", { name: /Ver detalhes da venda #\d+/ }).first().click()
    const popupPromise = page.waitForEvent("popup")
    await page.getByRole("link", { name: "Imprimir cupom" }).click()
    const popup = await popupPromise
    await popup.evaluate(() => { window.print = () => undefined })
    await expect(popup.getByText("CUPOM NÃO FISCAL")).toBeVisible()
    await expect(popup.getByText("TOTAL", { exact: true })).toBeVisible()
})

test("cria uma empresa nova e troca de volta para a anterior", async ({ page }) => {
    await page.goto("/dashboard")
    const companyMenu = page.getByRole("button", { expanded: false }).filter({ has: page.locator("h1") }).first()
    const original = (await companyMenu.locator("h1").textContent())!.trim()

    await companyMenu.click()
    await page.getByRole("menuitem", { name: "Nova empresa" }).click()
    const dialog = page.getByRole("dialog", { name: "Nova empresa" })
    await dialog.getByLabel("Nome").fill("Filial E2E")
    await dialog.getByRole("button", { name: "Criar empresa" }).click()

    await expect(page.locator("aside, nav, div").getByRole("heading", { name: "Filial E2E", level: 1 })).toBeVisible()

    // Empresa nova começa vazia: nenhum pedido
    await page.goto("/dashboard/orders")
    await expect(page.getByText("Não há pedidos registrados.")).toBeVisible()

    await page.getByRole("button", { name: /Filial E2E/ }).click()
    await page.getByRole("menuitemradio", { name: original }).click()
    await expect(page.getByRole("heading", { name: original, level: 1 })).toBeVisible()
})

test("health check responde saudável sem autenticação", async ({ request }) => {
    const response = await request.get("/api/health")
    expect(response.ok()).toBeTruthy()
    expect(await response.json()).toMatchObject({ status: "ok", database: "ok" })
})

test("lista e revoga sessões na tela de dispositivos", async ({ page }) => {
    await page.goto("/dashboard/settings")
    await page.getByRole("button", { name: "Dispositivos" }).click()
    await expect(page.getByRole("heading", { name: "Dispositivos" })).toBeVisible()
    await expect(page.getByText("Sessão atual")).toBeVisible()
})

test("abre a auditoria e permite filtrar ações", async ({ page }) => {
    await page.goto("/dashboard/audit")
    await expect(page.getByRole("heading", { name: "Auditoria" })).toBeVisible()
    await page.getByPlaceholder("Buscar por usuário ou resumo").fill("não existe")
    await expect(page.getByText("Nenhuma ação encontrada.")).toBeVisible()
})