import { mod11 } from "@/_lib/invoices/rules"

type Item = { name: string, ean?: string, unit?: string, quantity: string, price: string, total: string, extra?: string, taxes?: string }

const DEFAULT_ITEMS: Item[] = [
    { name: "ARROZ TIPO 1 5KG", ean: "7891000100103", quantity: "10.0000", price: "20.0000000000", total: "200.00" },
    // Desconto de 10 e IPI de 5: custo de 95 / 10 = 9,50
    { name: "QUEIJO &amp; CIA", unit: "kg", quantity: "10.5000", price: "10.0000000000", total: "105.00", extra: "<vDesc>10.00</vDesc>", taxes: "<IPI><IPITrib><vIPI>4.75</vIPI></IPITrib></IPI>" },
]

// NF-e 4.00 mínima, com o que a importação lê. A chave tem o dígito verificador correto
export function nfeXml({ number = 123, items = DEFAULT_ITEMS, issuer = "11222333000181", duplicates = true } = {}) {
    const base = `3526121122233300018155001${String(number).padStart(9, "0")}100000001`
    const key = `${base}${mod11(base)}`
    return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe versao="4.00" Id="NFe${key}">
<ide><cUF>35</cUF><mod>55</mod><serie>1</serie><nNF>${number}</nNF></ide>
<emit><CNPJ>${issuer}</CNPJ><xNome>Distribuidora Teste Ltda</xNome></emit>
<dest><CNPJ>99888777000166</CNPJ><xNome>Loja</xNome></dest>
${items.map((item, index) => `<det nItem="${index + 1}"><prod><cProd>${index}</cProd><cEAN>${item.ean ?? "SEM GTIN"}</cEAN><xProd>${item.name}</xProd><NCM>10063021</NCM><CFOP>5102</CFOP><uCom>${item.unit ?? "UN"}</uCom><qCom>${item.quantity}</qCom><vUnCom>${item.price}</vUnCom><vProd>${item.total}</vProd>${item.extra ?? ""}</prod><imposto><ICMS><ICMS00><orig>1</orig><CST>00</CST></ICMS00></ICMS>${item.taxes ?? ""}</imposto></det>`).join("\n")}
<total><ICMSTot><vNF>299.75</vNF></ICMSTot></total>
${duplicates ? "<cobr><dup><nDup>001</nDup><dVenc>2027-01-15</dVenc><vDup>149.88</vDup></dup><dup><nDup>002</nDup><dVenc>2027-02-15</dVenc><vDup>149.87</vDup></dup></cobr>" : ""}
</infNFe></NFe></nfeProc>`
}
