import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, requireUser } from "@/_lib/api"
import { toCashMovement, toCashRegister } from "@/_lib/cash"
import { financialEntryInclude, toFinancialEntry } from "@/_lib/finance"
import { purchaseInclude, toPurchase } from "@/_lib/purchases"
import { saleInclude, toClient, toCompany, toEmployee, toProduct, toSale, toSupplier } from "@/_lib/serializers"
import { toStockMovement } from "@/_lib/stock"

// Exporta os dados do usuário logado em JSON (portabilidade, LGPD art. 18).
// Sempre: perfil e vínculos. Das empresas em que ele é proprietário, todos os cadastros e o histórico
export async function GET() {
    try {
        const sessionUser = await requireUser()
        const db = getDb()

        const user = await db.user.findUniqueOrThrow({
            where: { id: sessionUser.id },
            select: {
                id: true, name: true, username: true, email: true, image: true, createdAt: true,
                memberships: { include: { company: true }, orderBy: { createdAt: "asc" } },
            },
        })

        // Consultas em sequência: o export é raro e assim não ocupa várias conexões ao mesmo tempo
        const ownedCompanies = []
        for (const membership of user.memberships.filter(m => m.role === "OWNER")) {
            const where = { companyId: membership.companyId }
            const members = await db.membership.findMany({ where, include: { user: { select: { name: true, username: true } } }, orderBy: { createdAt: "asc" } })
            const clients = await db.client.findMany({ where, orderBy: { name: "asc" } })
            const products = await db.product.findMany({ where, orderBy: { code: "asc" } })
            const suppliers = await db.supplier.findMany({ where, orderBy: { name: "asc" } })
            const employees = await db.employee.findMany({ where, orderBy: { name: "asc" } })
            const sales = await db.sale.findMany({ where, include: saleInclude, orderBy: { number: "asc" } })
            const purchases = await db.purchase.findMany({ where, include: purchaseInclude, orderBy: { number: "asc" } })
            const stockMovements = await db.stockMovement.findMany({ where, orderBy: { createdAt: "asc" } })
            const cashRegisters = await db.cashRegister.findMany({ where, include: { movements: { orderBy: { createdAt: "asc" } } }, orderBy: { number: "asc" } })
            const financialEntries = await db.financialEntry.findMany({ where, include: financialEntryInclude, orderBy: { createdAt: "asc" } })

            ownedCompanies.push({
                company: toCompany(membership.company),
                members: members.map(member => ({ name: member.user.name, username: member.user.username, role: member.role, joinedAt: member.createdAt })),
                clients: clients.map(toClient),
                products: products.map(toProduct),
                suppliers: suppliers.map(toSupplier),
                employees: employees.map(employee => toEmployee(employee, { showSalary: true })),
                sales: sales.map(toSale),
                purchases: purchases.map(toPurchase),
                financialEntries: financialEntries.map(toFinancialEntry),
                stockMovements: stockMovements.map(toStockMovement),
                cashRegisters: cashRegisters.map(register => ({ ...toCashRegister(register), movements: register.movements.map(toCashMovement) })),
            })
        }

        const body = {
            exportedAt: new Date().toISOString(),
            profile: { id: user.id, name: user.name, username: user.username, email: user.email, image: user.image, createdAt: user.createdAt },
            memberships: user.memberships.map(membership => ({ companyId: membership.companyId, companyName: membership.company.name, role: membership.role, joinedAt: membership.createdAt })),
            ownedCompanies,
        }

        const date = new Date().toISOString().slice(0, 10)
        return new NextResponse(JSON.stringify(body, null, 2), {
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Content-Disposition": `attachment; filename="vysesystem-${user.username}-${date}.json"`,
                "Cache-Control": "no-store",
            },
        })
    } catch (error) {
        return handleError(error)
    }
}