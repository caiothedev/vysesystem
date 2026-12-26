import "server-only"
import { Client, Company, Employee, Invoice, Product, Sale, Supplier } from "@vysesystem/types"
import { cancellableUntil } from "@/_lib/invoices/rules"
import type { Prisma } from "@/generated/prisma/client"

// Converte os modelos do Prisma (Decimal, null) para os tipos compartilhados de @vysesystem/types

export function toCompany(company: Prisma.CompanyModel): Company {
    return {
        id: company.id,
        name: company.name,
        image: company.image,
        cnpj: company.cnpj,
        address: company.address,
        phone: company.phone,
        status: company.status,
        stateRegistration: company.stateRegistration,
        uf: company.uf,
        taxRegime: company.taxRegime,
        maxDiscountPercent: Number(company.maxDiscountPercent),
        createdAt: company.createdAt.toISOString(),
    }
}

export function toClient(client: Prisma.ClientModel): Client {
    return {
        id: client.id,
        name: client.name,
        phone: client.phone,
        cpf: client.cpf ?? undefined,
        cnpj: client.cnpj ?? undefined,
        address: client.address,
        neighborhood: client.neighborhood,
        email: client.email,
        tag: client.tag,
        creditLimit: client.creditLimit === null ? undefined : Number(client.creditLimit),
    }
}

export function toProduct(product: Prisma.ProductModel): Product {
    return {
        id: product.id,
        code: product.code,
        barcode: product.barcode ?? undefined,
        name: product.name,
        finalPrice: Number(product.finalPrice),
        unitCost: Number(product.unitCost),
        quantityInStock: Number(product.quantityInStock),
        minStock: Number(product.minStock),
        weight: Number(product.weight),
        ncm: product.ncm,
        cfop: product.cfop,
        icmsSituation: product.icmsSituation,
        icmsOrigin: product.icmsOrigin,
        unit: product.unit,
        createdAt: product.createdAt,
    }
}

export function toEmployee(employee: Prisma.EmployeeModel, options: { showSalary?: boolean } = {}): Employee {
    return {
        id: employee.id,
        name: employee.name,
        email: employee.email,
        phone: employee.phone,
        salary: options.showSalary === false ? undefined : Number(employee.salary),
        role: employee.role,
        hireDate: employee.hireDate,
        workShift: employee.workShift ?? undefined,
    }
}

export function toSupplier(supplier: Prisma.SupplierModel): Supplier {
    return {
        id: supplier.id,
        name: supplier.name,
        cnpj: supplier.cnpj ?? undefined,
        email: supplier.email ?? undefined,
        phone: supplier.phone ?? undefined,
    }
}

export const saleInclude = {
    items: { orderBy: { id: "asc" } },
    payments: { orderBy: { amount: "desc" } },
    returns: { include: { items: true }, orderBy: { createdAt: "asc" } },
    cashier: { select: { name: true } },
    customer: { select: { name: true } },
    invoice: true,
} satisfies Prisma.SaleInclude

export function toInvoice(invoice: Prisma.InvoiceModel): Invoice {
    const until = cancellableUntil(invoice)
    return {
        id: invoice.id,
        saleId: invoice.saleId,
        provider: invoice.provider,
        environment: invoice.environment,
        status: invoice.status,
        attempts: invoice.attempts,
        number: invoice.number ?? undefined,
        series: invoice.series ?? undefined,
        accessKey: invoice.accessKey ?? undefined,
        protocol: invoice.protocol ?? undefined,
        xmlUrl: invoice.xmlUrl ?? undefined,
        danfeUrl: invoice.danfeUrl ?? undefined,
        qrCodeUrl: invoice.qrCodeUrl ?? undefined,
        message: invoice.message ?? undefined,
        cancelReason: invoice.cancelReason ?? undefined,
        authorizedAt: invoice.authorizedAt?.toISOString(),
        cancelledAt: invoice.cancelledAt?.toISOString(),
        createdAt: invoice.createdAt.toISOString(),
        cancellableUntil: until?.toISOString(),
    }
}

type SaleWithRelations = Prisma.SaleGetPayload<{ include: typeof saleInclude }>

export function toSale(sale: SaleWithRelations): Sale {
    return {
        id: sale.id,
        number: sale.number,
        subtotal: Number(sale.subtotal),
        discount: Number(sale.discount),
        total: Number(sale.total),
        paymentMethod: sale.paymentMethod,
        payments: sale.payments.map(payment => ({ method: payment.method, amount: Number(payment.amount) })),
        change: Number(sale.change),
        refundedTotal: Number(sale.refundedTotal),
        returns: sale.returns.map(saleReturn => ({
            id: saleReturn.id,
            amount: Number(saleReturn.amount),
            refundMethod: saleReturn.refundMethod,
            reason: saleReturn.reason,
            userName: saleReturn.userName,
            cashRegisterId: saleReturn.cashRegisterId ?? undefined,
            createdAt: saleReturn.createdAt.toISOString(),
            items: saleReturn.items.map(item => ({
                saleItemId: item.saleItemId ?? undefined,
                productName: item.productName,
                quantity: Number(item.quantity),
                unitPrice: Number(item.unitPrice),
                total: Number(item.total),
            })),
        })),
        status: sale.status,
        cashierId: sale.cashierId ?? "",
        cashierName: sale.cashierName ?? sale.cashier?.name ?? undefined,
        customerId: sale.customerId ?? undefined,
        customerName: sale.customerName ?? sale.customer?.name ?? undefined,
        cashRegisterId: sale.cashRegisterId ?? undefined,
        creditDueDate: sale.creditDueDate?.toISOString().slice(0, 10),
        offline: sale.offline || undefined,
        createdAt: sale.createdAt,
        items: sale.items.map(item => ({
            id: item.id,
            productId: item.productId ?? "",
            productName: item.productName,
            unit: item.unit,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            total: Number(item.total),
            returnedQuantity: Number(item.returnedQuantity),
        })),
        invoice: sale.invoice ? toInvoice(sale.invoice) : undefined,
    }
}