import type { FiscalEnvironment } from "@vysesystem/types"
import { type FiscalProvider, type NfceDocument, type ProviderResult, ProviderUnavailableError } from "./types"

// Integração com a API v2 da Focus NFe (https://focusnfe.com.br/doc/). O certificado digital, o CSC e a
// numeração da NFC-e ficam cadastrados no painel da Focus; aqui só vão os dados da venda.

const BASE_URLS: Record<FiscalEnvironment, string> = {
    HOMOLOGATION: "https://homologacao.focusnfe.com.br",
    PRODUCTION: "https://api.focusnfe.com.br",
}

const TIMEOUT_MS = 30_000

const round2 = (value: number) => Math.round(value * 100) / 100

// Corpo do POST /v2/nfce
export function toFocusPayload(document: NfceDocument) {
    const { customer } = document
    return {
        cnpj_emitente: document.issuer.cnpj,
        data_emissao: document.issuedAt.toISOString(),
        natureza_operacao: "VENDA AO CONSUMIDOR",
        presenca_comprador: 1,
        modalidade_frete: 9,
        local_destino: 1,
        ...(customer?.cpf ? { cpf_destinatario: customer.cpf } : {}),
        ...(customer?.cnpj ? { cnpj_destinatario: customer.cnpj } : {}),
        ...(customer && (customer.cpf || customer.cnpj) ? { nome_destinatario: customer.name } : {}),
        items: document.items.map(item => ({
            numero_item: item.number,
            codigo_produto: item.code,
            ...(item.barcode ? { codigo_barras_comercial: item.barcode, codigo_barras_tributavel: item.barcode } : {}),
            descricao: item.description,
            codigo_ncm: item.ncm,
            cfop: item.cfop,
            unidade_comercial: item.unit,
            unidade_tributavel: item.unit,
            quantidade_comercial: item.quantity,
            quantidade_tributavel: item.quantity,
            valor_unitario_comercial: item.unitPrice,
            valor_unitario_tributavel: item.unitPrice,
            valor_bruto: round2(item.gross),
            ...(item.discount > 0 ? { valor_desconto: round2(item.discount) } : {}),
            icms_origem: item.icmsOrigin,
            icms_situacao_tributaria: item.icmsSituation,
        })),
        formas_pagamento: document.payments.map(payment => ({
            forma_pagamento: payment.code,
            valor_pagamento: round2(payment.amount),
        })),
        ...(document.change > 0 ? { valor_troco: round2(document.change) } : {}),
    }
}

type FocusResponse = {
    status?: string
    status_sefaz?: string
    mensagem_sefaz?: string
    mensagem?: string
    codigo?: string
    numero?: string | number
    serie?: string | number
    chave_nfe?: string
    protocolo?: string
    caminho_xml_nota_fiscal?: string
    caminho_danfe?: string
    qrcode_url?: string
    url_consulta_nf?: string
    erros?: { mensagem?: string }[]
}

// Traduz a resposta da Focus. Os caminhos de XML e DANFE vêm relativos ao host da API
export function fromFocusResponse(body: FocusResponse, httpOk: boolean, baseUrl: string): ProviderResult {
    const absolute = (path?: string) => path ? new URL(path, baseUrl).toString() : undefined
    const sefazMessage = [body.status_sefaz, body.mensagem_sefaz].filter(Boolean).join(" - ")
    const errorMessage = body.erros?.map(error => error.mensagem).filter(Boolean).join("; ") || body.mensagem || sefazMessage

    if (!httpOk) return { status: "REJECTED", message: errorMessage || "A Focus NFe recusou a nota" }

    const common = {
        number: body.numero !== undefined ? Number(body.numero) : undefined,
        series: body.serie !== undefined ? Number(body.serie) : undefined,
        accessKey: body.chave_nfe?.replace(/\D/g, "") || undefined,
        protocol: body.protocolo,
        xmlUrl: absolute(body.caminho_xml_nota_fiscal),
        danfeUrl: absolute(body.caminho_danfe),
        qrCodeUrl: body.qrcode_url ?? body.url_consulta_nf,
        message: sefazMessage || body.mensagem,
    }

    switch (body.status) {
        case "autorizado":
            return { status: "AUTHORIZED", ...common }
        case "cancelado":
            return { status: "CANCELLED", ...common }
        case "processando_autorizacao":
            return { status: "PROCESSING", ...common }
        default:
            // erro_autorizacao, denegado ou algo novo: a tentativa não valeu e pode ser refeita
            return { status: "REJECTED", ...common, message: errorMessage || `Situação desconhecida: ${body.status ?? "sem status"}` }
    }
}

export function createFocusProvider(token: string, environment: FiscalEnvironment): FiscalProvider {
    const baseUrl = BASE_URLS[environment]
    const authorization = `Basic ${Buffer.from(`${token}:`).toString("base64")}`

    async function call(method: string, path: string, body?: unknown): Promise<ProviderResult> {
        let res: Response
        try {
            res = await fetch(new URL(path, baseUrl), {
                method,
                headers: { Authorization: authorization, "Content-Type": "application/json" },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: AbortSignal.timeout(TIMEOUT_MS),
            })
        } catch (error) {
            throw new ProviderUnavailableError(`Sem resposta da Focus NFe: ${(error as Error).message}`)
        }
        if (res.status >= 500) throw new ProviderUnavailableError(`A Focus NFe respondeu ${res.status}`)
        const data = (await res.json().catch(() => ({}))) as FocusResponse
        return fromFocusResponse(data, res.ok, baseUrl)
    }

    return {
        name: "focusnfe",
        environment,
        assignsNumber: false,
        emit: document => call("POST", `/v2/nfce?ref=${encodeURIComponent(document.reference)}`, toFocusPayload(document)),
        consult: reference => call("GET", `/v2/nfce/${encodeURIComponent(reference)}`),
        cancel: (reference, justification) => call("DELETE", `/v2/nfce/${encodeURIComponent(reference)}`, { justificativa: justification }),
    }
}