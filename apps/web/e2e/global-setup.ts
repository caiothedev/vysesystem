import { execFileSync } from "node:child_process"
import { Client } from "pg"

// Recria os dados de demonstração antes dos testes. Por segurança, só num banco cujo nome termine em "_e2e"
export default async function globalSetup() {
    const url = process.env.DATABASE_URL
    const databaseName = new URL(url ?? "postgresql://localhost/").pathname.slice(1)
    if (!url || !databaseName.endsWith("_e2e")) {
        throw new Error(`DATABASE_URL precisa apontar para um banco de E2E (nome terminando em "_e2e"); recebido: "${databaseName}"`)
    }

    // Apaga tudo (as tabelas filhas vão junto pelo CASCADE) e roda o seed de novo
    const client = new Client({ connectionString: url })
    await client.connect()
    try {
        await client.query(`TRUNCATE "User", "Company" CASCADE`)
    } finally {
        await client.end()
    }

    // Pelo próprio Node: no Windows o npx é um .cmd e o execFileSync não o encontra
    execFileSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], { stdio: "inherit", env: process.env })
}