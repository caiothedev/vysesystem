import "server-only"
import type { Prisma } from "@/generated/prisma/client"

type Counter = "saleCounter" | "purchaseCounter" | "cashRegisterCounter"

// Próximo número sequencial da empresa (venda, compra, caixa). O UPDATE trava a linha da empresa até o fim
// da transação, então duas operações simultâneas nunca recebem o mesmo número
export async function nextNumber(tx: Prisma.TransactionClient, companyId: string, counter: Counter): Promise<number> {
    const company = await tx.company.update({
        where: { id: companyId },
        data: { [counter]: { increment: 1 } },
        select: { saleCounter: true, purchaseCounter: true, cashRegisterCounter: true },
    })
    return company[counter]
}

// Trava a linha da empresa até o fim da transação. Serializa operações que checam e alteram o conjunto
// de membros (ex.: "não remover o último OWNER"), que de outro modo poderiam se cruzar
export async function lockCompany(tx: Prisma.TransactionClient, companyId: string) {
    await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`
}