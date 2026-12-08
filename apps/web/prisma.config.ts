import { defineConfig } from "prisma/config"
import { loadRootEnv } from "./load-env"

loadRootEnv()

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
        seed: "tsx prisma/seed.ts",
    },
    datasource: {
        // Só é exigida por comandos que acessam o banco (migrate, studio, seed)
        url: process.env.DATABASE_URL,
    },
})