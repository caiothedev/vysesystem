type Cell = string | number

function escape(cell: Cell): string {
    let text = String(cell)
    // Texto que começa com =, +, - ou @ vira fórmula no Excel; o apóstrofo impede (injeção de CSV)
    if (typeof cell === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(header: string[], rows: Cell[][]): string {
    return "﻿" + [header, ...rows].map(row => row.map(escape).join(";")).join("\r\n") + "\r\n"
}

// 1234.5 -> "1234,50" (sem separador de milhar, para a planilha ler como número)
export function csvMoney(value: { toString(): string } | number): string {
    return Number(value).toFixed(2).replace(".", ",")
}