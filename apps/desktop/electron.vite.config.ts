import { resolve } from "node:path"
import { defineConfig } from "electron-vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
    main: {
        envDir: resolve("../.."),
        // Os pacotes do monorepo são TypeScript puro: entram no bundle em vez de virar require() em tempo de execução
        build: { externalizeDeps: { exclude: ["@vysesystem/api-client", "@vysesystem/schemas", "@vysesystem/types", "zod"] } },
    },
    preload: {},
    renderer: {
        resolve: {
            alias: {
                "@": resolve("src/renderer/src"),
            },
        },
        plugins: [react(), tailwindcss()],
    },
})