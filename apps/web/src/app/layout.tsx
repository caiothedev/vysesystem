import { Geologica } from "next/font/google"
import Script from "next/script"
import { AuthProvider } from "@/_contexts/AuthContext"
import { QueryProvider } from "@/_contexts/QueryProvider"
import { SITE_URL } from "@/_lib/site"
import { metadata } from "./seo-metadata"
import "./globals.css"

const geologica = Geologica({
    subsets: ["latin"],
    display: "swap",
    variable: "--font-geologica",
})

export { metadata }

const schema = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "Organization",
            "name": "Vysesystem",
            "url": SITE_URL,
            "logo": `${SITE_URL}/logo.png`
        },
        {
            "@type": "SoftwareApplication",
            "name": "Vysesystem ERP, PDV, CRM",
            "applicationCategory": "BusinessApplication",
            "operatingSystem": "Web",
            "url": SITE_URL,
            "description": "Sistema ERP com PDV e CRM, financeiro e gestão empresarial.",
            "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "BRL"
            }
        }
    ]
}


export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
    return (
        <html lang="pt-BR">
            <head>
                <Script
                    id="schema-jsonld"
                    type="application/ld+json"
                    strategy="afterInteractive"
                    dangerouslySetInnerHTML={{
                        __html: JSON.stringify(schema),
                    }}
                />
            </head>
            <body className={`${geologica.className} ${geologica.variable}`}>
                <QueryProvider>
                    <AuthProvider>
                        {children}
                    </AuthProvider>
                </QueryProvider>
            </body>
        </html>
    )
}
