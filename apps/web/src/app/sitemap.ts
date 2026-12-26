import type { MetadataRoute } from "next"
import { SITE_URL } from "@/_lib/site"

// Páginas públicas, da mais para a menos importante. Ao criar uma página pública, inclua aqui
// (o teste src/__tests__/app/seo.test.ts avisa se faltar)
const pages: { path: string, priority: number }[] = [
    { path: "/", priority: 1 },
    { path: "/why", priority: 0.8 },
    { path: "/register", priority: 0.8 },
    { path: "/documentation", priority: 0.7 },
    { path: "/redefine", priority: 0.6 },
    { path: "/clients", priority: 0.6 },
    { path: "/login", priority: 0.5 },
    { path: "/careers", priority: 0.4 },
    { path: "/terms", priority: 0.2 },
    { path: "/privacy", priority: 0.2 },
]

// Gera /sitemap.xml
export default function sitemap(): MetadataRoute.Sitemap {
    return pages.map(({ path, priority }) => ({ url: path === "/" ? SITE_URL : `${SITE_URL}${path}`, priority }))
}
