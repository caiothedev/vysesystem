import type { Metadata } from "next"
import { SITE_URL } from "@/_lib/site"

// Metadados padrão de todas as páginas (o layout raiz os exporta)
export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: "Vysesystem",
    description: "Usado por milhares de clientes! O sistema ERP que conecta todas as áreas da sua empresa de ponta a ponta.",
    keywords: [
        "vysesystem", "pdv", "caiothedev",
        "crm", "erp", "gestão empresarial"
    ],
    openGraph: {
        type: "website",
        locale: "pt_BR",
        images: [{
            url: `${SITE_URL}/ogimage.png`,
            width: 2400,
            height: 1260,
            alt: "Preview do Vysesystem",
            type: "image/png"
        }],
        countryName: "Brasil",
    },
    twitter: {
        card: "summary_large_image",
        site: "@caioba2007",
        images: [`${SITE_URL}/ogimage.png`],
    },
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
        },
    },
    alternates: {
        languages: {
            "pt-BR": "/"
        }
    },
    other: {
        "google": "notranslate",
        "application-name": "Vysesystem",
    }
}
