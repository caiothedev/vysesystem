import { resolve } from "node:path"
import { loadEnvConfig } from "@next/env"

// Todas as variáveis do monorepo ficam num único .env na raiz (veja .env.example).
// Os comandos do app web rodam dentro de apps/web, então a raiz fica dois níveis acima.
// Variáveis já definidas no ambiente (CI, testes) têm prioridade sobre as do arquivo.
export const ROOT_DIR = resolve(process.cwd(), "../..")

export function loadRootEnv(): void {
    // forceReload: o Next já leu os .env de apps/web antes de carregar o next.config; recarrega a partir da raiz
    loadEnvConfig(ROOT_DIR, process.env.NODE_ENV !== "production", undefined, true)
}