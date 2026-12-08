import type { FiscalExportKind, FiscalReport, FiscalReportParams } from "@vysesystem/types"
import { request } from "./http"
import { toQuery } from "./query"

export function getFiscalReport(params: FiscalReportParams) {
    return request<FiscalReport>(`/api/fiscal${toQuery(params)}`)
}

// Caminho do CSV do mês (vendas ou devoluções); o download é feito pelo navegador, com o cookie da sessão
export function fiscalExportPath(params: FiscalReportParams & { kind: FiscalExportKind }) {
    return `/api/fiscal/export${toQuery(params)}`
}