import "server-only"
import { HttpError } from "@/_lib/errors"
import { createFocusProvider } from "./focusnfe"
import { simulatedProvider } from "./simulated"
import type { FiscalProvider } from "./types"

// Escolhe o provedor pelo ambiente:
// - FISCAL_PROVIDER=focusnfe com FOCUS_NFE_TOKEN (e FOCUS_NFE_ENVIRONMENT=producao para valer de verdade)
// - sem FISCAL_PROVIDER, ou "simulado": notas simuladas, sem valor fiscal (o padrão fora de produção)
export function getFiscalProvider(): FiscalProvider {
    const name = (process.env.FISCAL_PROVIDER ?? "").trim().toLowerCase()

    if (name === "focusnfe") {
        const token = process.env.FOCUS_NFE_TOKEN?.trim()
        if (!token) throw new HttpError("Emissão de NFC-e não configurada: falta FOCUS_NFE_TOKEN", 503)
        const environment = process.env.FOCUS_NFE_ENVIRONMENT?.trim().toLowerCase() === "producao" ? "PRODUCTION" : "HOMOLOGATION"
        return createFocusProvider(token, environment)
    }

    if (name === "" || name === "simulado") {
        // Em produção, nota simulada só se alguém pedir explicitamente
        if (name === "" && process.env.NODE_ENV === "production") {
            throw new HttpError("Emissão de NFC-e não configurada: defina FISCAL_PROVIDER", 503)
        }
        return simulatedProvider
    }

    throw new HttpError(`Provedor fiscal desconhecido: ${name}`, 503)
}

export type { FiscalProvider } from "./types"