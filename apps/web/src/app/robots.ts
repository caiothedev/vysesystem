import type { MetadataRoute } from "next"
import { SITE_URL } from "@/_lib/site"

// Gera /robots.txt. Painel, cupons e API exigem login, e os links de senha são de uso único: nada ali serve para busca
export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: ["/api/", "/dashboard", "/receipt/", "/reset-password", "/account-deleted"],
        },
        sitemap: `${SITE_URL}/sitemap.xml`,
        host: SITE_URL,
    }
}
