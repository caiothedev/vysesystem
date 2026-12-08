import { expect, test as setup } from "@playwright/test"

// Entra uma vez com o usuário de demonstração e guarda a sessão para os outros testes
setup("login com o usuário de demonstração", async ({ page }) => {
    await page.goto("/login")
    await page.getByPlaceholder("Digite seu Nome de Usuário").fill("caio")
    await page.getByPlaceholder("Digite sua Senha").fill("12345678")
    await page.getByRole("button", { name: "Entrar" }).click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByText("Pedido de Venda")).toBeVisible()

    await page.context().storageState({ path: "e2e/.auth/user.json" })
})