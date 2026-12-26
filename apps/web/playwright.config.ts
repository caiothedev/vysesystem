import { defineConfig, devices } from "@playwright/test"

// Testes de ponta a ponta: sobem o app (build de produção no CI, dev localmente) contra um banco próprio,
// recriado com os dados de demonstração antes de cada execução (veja e2e/global-setup.ts)
const PORT = Number(process.env.E2E_PORT ?? 3100)
const baseURL = `http://localhost:${PORT}`

export default defineConfig({
    testDir: "./e2e",
    globalSetup: "./e2e/global-setup.ts",
    // Os testes compartilham o banco e o caixa do usuário de demonstração: rodam um de cada vez
    fullyParallel: false,
    workers: 1,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL,
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        { name: "setup", testMatch: /auth\.setup\.ts/, use: { channel: process.env.E2E_CHANNEL } },
        {
            name: "chromium",
            // E2E_CHANNEL=chrome (ou msedge) usa o navegador já instalado, sem baixar o Chromium do Playwright
            use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL, viewport: { width: 1440, height: 900 }, storageState: "e2e/.auth/user.json" },
            dependencies: ["setup"],
        },
    ],
    webServer: {
        command: process.env.CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "pipe",
    },
})