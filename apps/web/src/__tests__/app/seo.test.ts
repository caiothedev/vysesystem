import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import robots from "@/app/robots"
import sitemap from "@/app/sitemap"
import { metadata } from "@/app/seo-metadata"
import { SITE_URL } from "@/_lib/site"

const appDir = path.resolve(__dirname, "../../app")
const publicDir = path.resolve(__dirname, "../../../public")

// Rotas de página a partir das pastas: "(useful)/why/page.tsx" -> "/why"
function pageRoutes(): string[] {
    return readdirSync(appDir, { recursive: true, encoding: "utf8" })
        .map(file => file.replaceAll("\\", "/"))
        .filter(file => /(^|\/)page\.tsx$/.test(file))
        .map(file => `/${file.split("/").slice(0, -1).filter(part => !part.startsWith("(")).join("/")}`)
}

// Públicas, mas fora da busca
const notListed = ["/forgot-password"]

describe("SEO", () => {
    const { rules } = robots()
    const disallow = (Array.isArray(rules) ? rules[0] : rules).disallow as string[]
    const isBlocked = (route: string) => disallow.some(prefix => `${route}/`.startsWith(prefix))

    it("o sitemap tem todas as páginas públicas e nenhuma bloqueada", () => {
        const listed = sitemap().map(entry => new URL(entry.url).pathname).sort()
        expect(listed).toEqual(pageRoutes().filter(route => !isBlocked(route) && !notListed.includes(route)).sort())
    })

    it("o robots aponta para o sitemap e bloqueia o painel", () => {
        expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`)
        expect(isBlocked("/dashboard/sales")).toBe(true)
        expect(isBlocked("/api/me")).toBe(true)
    })

    it("a imagem social existe e tem o tamanho anunciado", () => {
        const image = (metadata.openGraph!.images as { url: string, width: number, height: number }[])[0]
        const file = path.join(publicDir, new URL(image.url).pathname)
        expect(existsSync(file)).toBe(true)
        // Largura e altura ficam no cabeçalho IHDR do PNG
        const bytes = readFileSync(file)
        expect(bytes.subarray(1, 4).toString()).toBe("PNG")
        expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([image.width, image.height])
    })
})
