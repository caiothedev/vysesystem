import "server-only"
import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import { HttpError } from "@/_lib/errors"
import { parseNumericQuery } from "@/_lib/pagination"
import { barcodeVariants } from "@/_lib/schemas"

type Db = PrismaClient | Prisma.TransactionClient

// Código interno e código de barras são únicos por empresa; a violação vira um 409 legível
export function duplicateCodeError(error: unknown): unknown {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // Onde o Prisma descreve a restrição muda conforme o adaptador, então procura o campo em todo o meta
        const isBarcode = JSON.stringify(error.meta ?? {}).includes("barcode") || error.message.includes("barcode")
        return new HttpError(`Já existe um produto com esse código${isBarcode ? " de barras" : ""}`, 409)
    }
    return error
}

// Produto cujo código de barras ou código interno é exatamente o termo. O código de barras vem primeiro:
// 8 dígitos podem ser as duas coisas, e quem bipou espera o produto da etiqueta
export async function findExactProduct(db: Db, companyId: string, term: string) {
    const barcodes = barcodeVariants(term)
    if (barcodes.length > 0) {
        const product = await db.product.findFirst({ where: { companyId, barcode: { in: barcodes } } })
        if (product) return product
    }
    const code = parseNumericQuery(term)
    return code === null ? null : db.product.findUnique({ where: { companyId_code: { companyId, code } } })
}
