import { expect, test, type Page } from "@playwright/test"

// Estes testes criam a própria conta: não usam a sessão do usuário de demonstração
// e têm um IP próprio, para uma nova tentativa não esbarrar no limite de 10 logins a cada 15 minutos
test.use({ storageState: { cookies: [], origins: [] } })
test.beforeEach(async ({ context }, { testId, retry }) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": `e2e-${testId}-${retry}` })
})

const password = "senha-inicial-1"
const newPassword = "senha-trocada-2"

async function register(page: Page, username: string) {
    await page.goto("/register")
    await page.getByPlaceholder("Digite seu Nome", { exact: true }).fill("Joana Teste")
    await page.getByPlaceholder("Digite um Nome de Usuário").fill(username)
    await page.getByPlaceholder("Digite seu melhor E-mail").fill(`${username}@exemplo.com`)
    await page.getByPlaceholder("Digite uma boa Senha").fill(password)
    await page.getByPlaceholder("Confirme a sua Senha").fill(password)
    await page.getByRole("button", { name: "Criar Conta" }).click()
    await expect(page.getByText("Pedido de Venda")).toBeVisible()
}

async function login(page: Page, username: string, withPassword: string) {
    await page.goto("/login")
    await page.getByPlaceholder("Digite seu Nome de Usuário").fill(username)
    await page.getByPlaceholder("Digite sua Senha").fill(withPassword)
    await page.getByRole("button", { name: "Entrar" }).click()
}

test("cadastro entra direto no painel e a sessão continua valendo", async ({ page }, { retry }) => {
    await register(page, `joana-cadastro-${retry}`)

    // As requisições seguintes ao cadastro também precisam ser aceitas, inclusive depois de recarregar
    await page.goto("/dashboard/orders")
    await expect(page.getByText("Não há pedidos registrados.")).toBeVisible()
    await page.reload()
    await expect(page.getByText("Não há pedidos registrados.")).toBeVisible()

    // O nome de usuário já está em uso
    await page.context().clearCookies()
    await page.goto("/register")
    await page.getByPlaceholder("Digite seu Nome", { exact: true }).fill("Outra Joana")
    await page.getByPlaceholder("Digite um Nome de Usuário").fill(`joana-cadastro-${retry}`)
    await page.getByPlaceholder("Digite seu melhor E-mail").fill("outra@exemplo.com")
    await page.getByPlaceholder("Digite uma boa Senha").fill(password)
    await page.getByPlaceholder("Confirme a sua Senha").fill(password)
    await page.getByRole("button", { name: "Criar Conta" }).click()
    await expect(page.locator("form").getByRole("alert")).toBeVisible()
    await expect(page).toHaveURL(/\/register/)
})

test("troca de senha mantém este dispositivo, derruba os outros e invalida a senha antiga", async ({ page, browser }, { retry }) => {
    const username = `joana-senha-${retry}`
    await register(page, username)

    const otherDevice = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const otherPage = await otherDevice.newPage()
    await login(otherPage, username, password)
    await expect(otherPage.getByText("Pedido de Venda")).toBeVisible()

    await page.goto("/dashboard/settings")
    await page.getByLabel("Senha atual").fill("senha-errada")
    await page.getByLabel("Nova senha", { exact: true }).fill(newPassword)
    await page.getByLabel("Repita a nova senha").fill(newPassword)
    await page.getByRole("button", { name: "Trocar senha" }).click()
    await expect(page.getByText(/senha atual.*incorreta/i).first()).toBeVisible()

    await page.getByLabel("Senha atual").fill(password)
    await page.getByRole("button", { name: "Trocar senha" }).click()
    await expect(page.getByText("Senha alterada!", { exact: false })).toBeVisible()

    // Quem trocou continua dentro
    await page.goto("/dashboard/orders")
    await expect(page.getByText("Não há pedidos registrados.")).toBeVisible()

    // O outro dispositivo volta para o login; a senha antiga não entra mais, a nova entra
    await otherPage.goto("/dashboard/orders")
    await expect(otherPage).toHaveURL(/\/login/)
    await login(otherPage, username, password)
    await expect(otherPage.locator("form").getByRole("alert")).toBeVisible()
    await login(otherPage, username, newPassword)
    await expect(otherPage.getByText("Pedido de Venda")).toBeVisible()
    await otherDevice.close()
})
