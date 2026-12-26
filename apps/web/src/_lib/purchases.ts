import "server-only"
import type { Purchase } from "@vysesystem/types"
import type { Prisma } from "@/generated/prisma/client"

export const purchaseInclude = { items: true } satisfies Prisma.PurchaseInclude

export function toPurchase(purchase: Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>): Purchase {
    return {
        id: purchase.id,
        number: purchase.number,
        supplierId: purchase.supplierId ?? undefined,
        supplierName: purchase.supplierName,
        invoiceNumber: purchase.invoiceNumber ?? undefined,
        invoiceKey: purchase.invoiceKey ?? undefined,
        notes: purchase.notes ?? undefined,
        total: Number(purchase.total),
        status: purchase.status,
        userName: purchase.userName ?? undefined,
        createdAt: purchase.createdAt.toISOString(),
        items: purchase.items.map(item => ({
            productId: item.productId ?? undefined,
            productName: item.productName,
            quantity: Number(item.quantity),
            unitCost: Number(item.unitCost),
            total: Number(item.total),
        })),
    }
}