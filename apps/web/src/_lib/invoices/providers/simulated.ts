import { randomInt } from "node:crypto"
import { UF_CODES, buildAccessKey } from "@/_lib/invoices/rules"
import type { FiscalProvider, NfceDocument, ProviderResult } from "./types"

// Provedor de desenvolvimento: autoriza na hora, sem falar com a SEFAZ, e gera uma chave de acesso no formato
// oficial (com dígito verificador). As notas saem em homologação, sem valor fiscal
export const simulatedProvider: FiscalProvider = {
    name: "simulado",
    environment: "HOMOLOGATION",
    assignsNumber: true,

    async emit(document: NfceDocument): Promise<ProviderResult> {
        const series = document.series ?? 1
        const number = document.number ?? 1
        const accessKey = buildAccessKey({
            uf: document.issuer.uf,
            issuedAt: document.issuedAt,
            cnpj: document.issuer.cnpj,
            series,
            number,
            randomCode: randomInt(0, 100_000_000),
        })
        // Protocolo de autorização: cUF + ano + sequência, 15 dígitos como os da SEFAZ
        const protocol = `${UF_CODES[document.issuer.uf]}${String(document.issuedAt.getUTCFullYear() % 100).padStart(2, "0")}${String(randomInt(0, 10 ** 11)).padStart(11, "0")}`
        return {
            status: "AUTHORIZED",
            number,
            series,
            accessKey,
            protocol,
            message: "Autorizado o uso da NFC-e (simulado, sem valor fiscal)",
        }
    },

    // Só há consulta pendente se o servidor caiu no meio da emissão: aqui nada foi enviado, então pode reemitir
    async consult(): Promise<ProviderResult> {
        return { status: "REJECTED", message: "A emissão foi interrompida antes de terminar. Emita novamente." }
    },

    async cancel(): Promise<ProviderResult> {
        return { status: "CANCELLED", message: "Cancelamento homologado (simulado)" }
    },
}