import type { MemberRole } from "@vysesystem/types"

// O que cada papel pode fazer na empresa. As rotas de API conferem com requireAccess (em api.ts).
// CASHIER opera o caixa: vende (inclusive fiado), recebe o fiado, emite a NFC-e, cadastra clientes e movimenta o próprio caixa.
// MANAGER administra a loja: produtos, estoque, compras, colaboradores, cancelamentos (de venda e de NFC-e),
// contas a pagar e a receber e relatórios.
// OWNER pode tudo, inclusive editar a empresa e gerenciar os membros e seus papéis.
const CASHIER = [
    "clients.read",
    "clients.write",
    "products.read",
    "employees.read",
    "sales.read",
    "sales.create",
    "sales.complete",
    "cash.operate",
    "invoices.emit",
    "credit.receive",
] as const

const MANAGER = [
    ...CASHIER,
    "clients.delete",
    "products.write",
    "stock.read",
    "stock.adjust",
    "employees.salary",
    "employees.write",
    "suppliers.read",
    "suppliers.write",
    "sales.cancel",
    "sales.return",
    "sales.report",
    "purchases.read",
    "purchases.write",
    "cash.manage",
    "audit.read",
    "invoices.cancel",
    "finance.manage",
] as const

const OWNER = [
    ...MANAGER,
    "company.manage",
] as const

export type Permission = (typeof OWNER)[number]

const PERMISSIONS: Record<MemberRole, ReadonlySet<Permission>> = {
    CASHIER: new Set(CASHIER),
    MANAGER: new Set(MANAGER),
    OWNER: new Set(OWNER),
}

export const FORBIDDEN = "Você não tem permissão para esta ação"

export const MEMBER_ROLES: readonly MemberRole[] = ["OWNER", "MANAGER", "CASHIER"]

export function can(role: MemberRole | null | undefined, permission: Permission): boolean {
    return role ? PERMISSIONS[role].has(permission) : false
}