import { z } from "zod"
import { isValidGtin } from "./barcode"
import { MAX_DISCOUNT_PERCENT } from "./discount"
import { PAYMENT_METHODS, toCents } from "./money"
import { toQuantity } from "./quantity"

// Schemas de validação do corpo das rotas de API, compartilhados entre o web (servidor e formulários) e o desktop

export const PASSWORD_MIN_LENGTH = 8

export { toCents }

const MAX_QUANTITY = 999_999
const hasQuantityPrecision = (value: number) => toQuantity(value) === value

// Quantidade com até 3 casas. Se a unidade do produto aceita fração, quem confere é a API (isValidQuantity)
const quantity = z.number("Quantidade inválida")
    .positive("Quantidade deve ser maior que zero")
    .max(MAX_QUANTITY, "Quantidade muito alta")
    .refine(hasQuantityPrecision, "Quantidade aceita até 3 casas decimais")

const stockQuantity = (name: string) => z.number(`${name} inválido`)
    .min(0, `${name} não pode ser negativo`)
    .max(MAX_QUANTITY, `${name} muito alto`)
    .refine(hasQuantityPrecision, `${name} aceita até 3 casas decimais`)

// Data sem horário: "2026-12-31"
const dateOnly = (message: string) => z.iso.date(message)

// Nome de usuário normalizado: "Caio" e "caio" são a mesma conta
const username = (message: string) => z.string().trim().toLowerCase().min(1, message)

export const loginSchema = z.object({
    username: username("Usuário e senha são obrigatórios"),
    password: z.string().min(1, "Usuário e senha são obrigatórios"),
})

// E-mail normalizado: comparações de login/cadastro não dependem de maiúsculas
const email = z.string().trim().toLowerCase().pipe(z.email("E-mail inválido"))

const newPassword = z.string().min(PASSWORD_MIN_LENGTH, `Senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres`)

export const registerSchema = z.object({
    name: z.string().trim().min(3, "Nome deve ter pelo menos 3 caracteres"),
    username: z.string().trim().toLowerCase().min(3, "Nome de usuário deve ter pelo menos 3 caracteres"),
    email,
    password: newPassword,
})

export const forgotPasswordSchema = z.object({
    username: username("Usuário e e-mail são obrigatórios"),
    email,
})

export const resetPasswordSchema = z.object({
    token: z.string().min(1, "Link de recuperação inválido"),
    newPassword,
})

// Campos opcionais sem default: o PATCH reaproveita o schema com .partial() sem sobrescrever o que não foi enviado
export const clientSchema = z.object({
    name: z.string().trim().min(1, "Nome é obrigatório"),
    email,
    phone: z.string().trim().optional(),
    cpf: z.string().trim().optional(),
    cnpj: z.string().trim().optional(),
    address: z.string().trim().optional(),
    neighborhood: z.string().trim().optional(),
    tag: z.string().trim().optional(),
    // Limite de fiado; null tira o limite
    creditLimit: z.number("Limite de fiado inválido").min(0, "Limite de fiado não pode ser negativo").transform(toCents).nullable().optional(),
})

// Mesmo padrão do clientSchema: o PATCH usa .partial() e só altera o que foi enviado
export const UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"]
export const TAX_REGIMES = ["SIMPLES_NACIONAL", "SIMPLES_NACIONAL_EXCESSO", "REGIME_NORMAL"] as const

export const companySchema = z.object({
    name: z.string().trim().min(1, "Nome é obrigatório"),
    // Guardado só com os dígitos; vazio é permitido para empresas sem CNPJ cadastrado
    cnpj: z.string().transform(v => v.replace(/\D/g, "")).refine(v => v.length === 0 || v.length === 14, "CNPJ deve ter 14 dígitos").optional(),
    address: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    status: z.enum(["open", "closed"]).optional(),
    stateRegistration: z.string().trim().toUpperCase()
        .transform(v => v === "ISENTO" ? v : v.replace(/\D/g, ""))
        .refine(v => v.length <= 14, "Inscrição estadual inválida").optional(),
    uf: z.string().trim().toUpperCase().refine(v => v === "" || UFS.includes(v), "UF inválida").optional(),
    taxRegime: z.enum(TAX_REGIMES, "Regime tributário inválido").optional(),
    maxDiscountPercent: z.number("Limite de desconto inválido")
        .min(0, "O limite de desconto não pode ser negativo")
        .max(MAX_DISCOUNT_PERCENT, `O limite de desconto pode ser de no máximo ${MAX_DISCOUNT_PERCENT}%`)
        .transform(toCents)
        .optional(),
})

export const createCompanySchema = companySchema.pick({ name: true, cnpj: true })

export const switchCompanySchema = z.object({
    companyId: z.string().min(1, "Selecione a empresa"),
})

// Mesmo padrão: sem defaults, para o PATCH com .partial() só alterar o que foi enviado
export const productSchema = z.object({
    // Opcional na criação: sem código, a API usa o próximo número livre da empresa
    code: z.number("Código inválido").int("Código deve ser um número inteiro").positive("Código deve ser maior que zero").optional(),
    // Vazio tira o código de barras
    barcode: z.string().transform(v => v.replace(/\s/g, "")).refine(v => v === "" || isValidGtin(v), "Código de barras inválido (use o EAN/GTIN de 8, 12, 13 ou 14 dígitos)").transform(v => v || null).nullable().optional(),
    name: z.string().trim().min(1, "Nome é obrigatório"),
    finalPrice: z.number("Preço de venda inválido").min(0, "Preço de venda não pode ser negativo").transform(toCents),
    unitCost: z.number("Custo unitário inválido").min(0, "Custo unitário não pode ser negativo").transform(toCents),
    quantityInStock: stockQuantity("Estoque").optional(),
    minStock: stockQuantity("Estoque mínimo").optional(),
    weight: z.number("Peso inválido").min(0, "Peso não pode ser negativo").optional(),
    ncm: z.string().transform(v => v.replace(/\D/g, "")).refine(v => v === "" || v.length === 8, "NCM deve ter 8 dígitos").optional(),
    cfop: z.string().regex(/^[1-7]\d{3}$/, "CFOP deve ter 4 dígitos").optional(),
    icmsSituation: z.string().regex(/^\d{2,3}$/, "CST/CSOSN inválido").optional(),
    icmsOrigin: z.number("Origem inválida").int().min(0, "Origem inválida").max(8, "Origem inválida").optional(),
    unit: z.string().trim().toUpperCase().min(1, "Unidade é obrigatória").max(6, "Unidade deve ter até 6 letras").optional(),
})

export const employeeSchema = z.object({
    name: z.string().trim().min(1, "Nome é obrigatório"),
    email,
    phone: z.string().trim().optional(),
    salary: z.number("Salário inválido").min(0, "Salário não pode ser negativo"),
    role: z.string().trim().min(1, "Cargo é obrigatório"),
    // Aceita "2025-01-31" (input date) ou ISO completo
    hireDate: z.coerce.date("Data de admissão inválida"),
    // null remove o turno no PATCH
    workShift: z.enum(["morning", "afternoon", "night", "full"]).nullable().optional(),
})

// Campos opcionais vazios viram null no banco
const optionalText = z.string().trim().transform(v => v || null).optional()

export const supplierSchema = z.object({
    name: z.string().trim().min(1, "Nome é obrigatório"),
    cnpj: z.string().transform(v => v.replace(/\D/g, "")).refine(v => v.length === 0 || v.length === 14, "CNPJ deve ter 14 dígitos").transform(v => v || null).optional(),
    email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email("E-mail inválido")])).transform(v => v || null).optional(),
    phone: optionalText,
})

export { PAYMENT_METHODS, type PaymentMethodValue } from "./money"

export const paymentMethodSchema = z.enum(PAYMENT_METHODS, "Forma de pagamento inválida")

// Valor entregue em cada forma. Em dinheiro pode passar do total (a diferença vira troco)
export const salePaymentSchema = z.object({
    method: paymentMethodSchema,
    amount: z.number("Valor inválido").positive("Valor do pagamento deve ser maior que zero").transform(toCents),
})

// Com payments, a venda pode ser paga em várias formas; só com paymentMethod, o total inteiro vai nela
export const createSaleSchema = z.object({
    items: z.array(z.object({
        productId: z.string().min(1),
        quantity,
        // Preço cobrado na hora da venda; só vale em venda offline (a API confere e registra a diferença)
        unitPrice: z.number("Preço inválido").min(0, "Preço inválido").transform(toCents).optional(),
    })).min(1, "A venda precisa de pelo menos um item"),
    discount: z.number().min(0, "Desconto não pode ser negativo").default(0),
    paymentMethod: paymentMethodSchema.optional(),
    payments: z.array(salePaymentSchema).min(1, "Informe pelo menos uma forma de pagamento").max(10, "Formas de pagamento demais").optional(),
    status: z.enum(["PENDING", "COMPLETED"]).default("COMPLETED"),
    cashierId: z.string().optional(),
    customerId: z.string().optional(),
    // Vencimento do fiado; sem ele, 30 dias
    creditDueDate: dateOnly("Vencimento inválido").optional(),
    // Gerada pelo caixa uma vez por venda e repetida nas novas tentativas: a mesma chave nunca cria duas vendas
    idempotencyKey: z.uuid("Chave de idempotência inválida").optional(),
    // Venda feita sem conexão: quando aconteceu e em qual empresa o caixa estava
    offline: z.object({
        createdAt: z.iso.datetime({ offset: true, message: "Data da venda inválida" }),
        companyId: z.string().min(1),
    }).optional(),
}).refine(data => !data.offline || (data.idempotencyKey && data.status === "COMPLETED"), {
    message: "Venda offline precisa da chave de idempotência e estar concluída", path: ["offline"],
}).refine(data => data.paymentMethod || data.payments, { message: "Informe a forma de pagamento", path: ["payments"] })
    // Fora da venda offline, o preço vindo do cliente é descartado
    .transform(data => data.offline ? data : { ...data, items: data.items.map(({ productId, quantity }): typeof data.items[number] => ({ productId, quantity })) })

// Devolução de itens de uma venda concluída
export const createSaleReturnSchema = z.object({
    items: z.array(z.object({
        saleItemId: z.string().min(1),
        quantity,
    })).min(1, "Selecione pelo menos um item para devolver"),
    refundMethod: paymentMethodSchema,
    reason: z.string().trim().min(1, "Informe o motivo").max(200, "Motivo muito longo"),
})

export const updateSaleStatusSchema = z.object({
    status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]),
})

const money = (message: string) => z.number(message).min(0, message).transform(toCents)
const optionalNote = z.string().trim().max(500, "Texto muito longo").transform(v => v || undefined).optional()
const reason = z.string().trim().min(1, "Informe o motivo").max(200, "Motivo muito longo")

// Conta do usuário

export const updateProfileSchema = z.object({
    name: registerSchema.shape.name,
    username: registerSchema.shape.username,
    email,
}).partial().refine(data => Object.keys(data).length > 0, "Nada para atualizar")

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, "Informe a senha atual"),
    newPassword,
})

export const deleteAccountSchema = z.object({
    password: z.string().min(1, "Informe a senha"),
})

// Membros da empresa

export const memberRoleSchema = z.enum(["OWNER", "MANAGER", "CASHIER"], "Papel inválido")

export const addMemberSchema = z.object({
    username: username("Informe o nome de usuário"),
    role: memberRoleSchema,
})

export const updateMemberSchema = z.object({
    role: memberRoleSchema,
})

// Estoque e compras

export const stockAdjustmentSchema = z.object({
    quantity: z.number("Quantidade inválida")
        .refine(v => v !== 0, "Quantidade não pode ser zero")
        .refine(v => Math.abs(v) <= MAX_QUANTITY, "Quantidade muito alta")
        .refine(hasQuantityPrecision, "Quantidade aceita até 3 casas decimais"),
    reason,
})

export const createPurchaseSchema = z.object({
    supplierId: z.string().min(1, "Selecione o fornecedor"),
    invoiceNumber: z.string().trim().max(60, "Número da nota muito longo").transform(v => v || undefined).optional(),
    notes: optionalNote,
    items: z.array(z.object({
        productId: z.string().min(1),
        quantity,
        unitCost: money("Custo unitário inválido"),
    })).min(1, "A entrada precisa de pelo menos um item"),
    updateCost: z.boolean().default(true),
    // Compra a prazo: gera as contas a pagar
    payable: z.object({
        dueDate: dateOnly("Vencimento inválido"),
        installments: z.number("Parcelas inválidas").int("Parcelas inválidas").min(1, "Parcelas inválidas").max(36, "Até 36 parcelas").default(1),
    }).optional(),
})

export const updatePurchaseStatusSchema = z.object({
    status: z.literal("CANCELLED", "Status inválido"),
})

// Caixa

export const openCashRegisterSchema = z.object({
    openingAmount: money("Valor de abertura inválido"),
    notes: optionalNote,
})

export const cashMovementSchema = z.object({
    type: z.enum(["WITHDRAWAL", "DEPOSIT"], "Tipo inválido"),
    amount: money("Valor inválido").refine(v => v > 0, "Valor deve ser maior que zero"),
    reason,
})

export const closeCashRegisterSchema = z.object({
    closingAmount: money("Valor contado inválido"),
    notes: optionalNote,
})

// Contas a pagar e a receber

export const FINANCIAL_ENTRY_TYPES = ["PAYABLE", "RECEIVABLE"] as const

// O valor é o total; com parcelas, ele é dividido em vencimentos mensais
export const createFinancialEntrySchema = z.object({
    type: z.enum(FINANCIAL_ENTRY_TYPES, "Tipo inválido"),
    description: z.string().trim().min(1, "Descrição é obrigatória").max(200, "Descrição muito longa"),
    category: z.string().trim().max(60, "Categoria muito longa").optional(),
    amount: money("Valor inválido").refine(v => v > 0, "Valor deve ser maior que zero"),
    dueDate: dateOnly("Vencimento inválido"),
    installments: z.number("Parcelas inválidas").int("Parcelas inválidas").min(1, "Parcelas inválidas").max(36, "Até 36 parcelas").default(1),
    clientId: z.string().min(1).optional(),
    supplierId: z.string().min(1).optional(),
})

export const updateFinancialEntrySchema = z.object({
    description: createFinancialEntrySchema.shape.description,
    category: z.string().trim().max(60, "Categoria muito longa"),
    dueDate: createFinancialEntrySchema.shape.dueDate,
    status: z.literal("CANCELLED", "Status inválido"),
}).partial().refine(data => Object.keys(data).length > 0, "Nada para atualizar")

// Fiado não paga conta: a baixa precisa de dinheiro de verdade
export const financialPaymentSchema = z.object({
    amount: money("Valor inválido").refine(v => v > 0, "Valor deve ser maior que zero"),
    method: z.enum(PAYMENT_METHODS, "Forma de pagamento inválida").refine(v => v !== "STORE_CREDIT", "Escolha como o valor foi pago"),
    // Em dinheiro, registra a entrada ou a saída no caixa aberto do usuário
    useCashRegister: z.boolean().default(true),
})

// Importação de produtos

export const MAX_IMPORT_LENGTH = 2_000_000

export const importProductsSchema = z.object({
    format: z.enum(["csv", "nfe"], "Formato inválido"),
    content: z.string().min(1, "O arquivo está vazio").max(MAX_IMPORT_LENGTH, "Arquivo grande demais (até 2 MB)"),
    // Sem commit, só confere o arquivo e devolve o que seria feito
    commit: z.boolean().default(false),
    // NF-e: margem sobre o custo para o preço dos produtos novos (a nota só traz o custo)
    markupPercent: z.number("Margem inválida").min(0, "Margem inválida").max(1000, "Margem inválida").default(50),
    // NF-e: registra também a entrada de mercadoria, que soma ao estoque
    registerPurchase: z.boolean().default(true),
})

// NFC-e: a SEFAZ exige justificativa de 15 a 255 caracteres para o cancelamento
export const cancelInvoiceSchema = z.object({
    justification: z.string().trim()
        .min(15, "A justificativa deve ter pelo menos 15 caracteres")
        .max(255, "A justificativa deve ter até 255 caracteres"),
})

export type ClientInput = z.input<typeof clientSchema>
export type CompanyInput = z.input<typeof companySchema>
export type CreateCompanyInput = z.input<typeof createCompanySchema>
export type CreateSaleInput = z.input<typeof createSaleSchema>
export type SalePaymentInput = z.input<typeof salePaymentSchema>
export type CreateSaleReturnInput = z.input<typeof createSaleReturnSchema>
export type ProductInput = z.input<typeof productSchema>
export type EmployeeInput = z.input<typeof employeeSchema>
export type SupplierInput = z.input<typeof supplierSchema>
export type UpdateProfileInput = z.input<typeof updateProfileSchema>
export type ChangePasswordInput = z.input<typeof changePasswordSchema>
export type AddMemberInput = z.input<typeof addMemberSchema>
export type StockAdjustmentInput = z.input<typeof stockAdjustmentSchema>
export type CreatePurchaseInput = z.input<typeof createPurchaseSchema>
export type OpenCashRegisterInput = z.input<typeof openCashRegisterSchema>
export type CashMovementInput = z.input<typeof cashMovementSchema>
export type CloseCashRegisterInput = z.input<typeof closeCashRegisterSchema>
export type CreateFinancialEntryInput = z.input<typeof createFinancialEntrySchema>
export type UpdateFinancialEntryInput = z.input<typeof updateFinancialEntrySchema>
export type FinancialPaymentInput = z.input<typeof financialPaymentSchema>
export type ImportProductsInput = z.input<typeof importProductsSchema>
export type CancelInvoiceInput = z.input<typeof cancelInvoiceSchema>

export * from "./payments"
export * from "./quantity"
export * from "./barcode"
export * from "./discount"