import { NextResponse } from "next/server"
import { getDb } from "@/_lib/db"
import { handleError, parseBody, requireAccess } from "@/_lib/api"
import { can } from "@/_lib/permissions"
import { toEmployee } from "@/_lib/serializers"
import { employeeSchema } from "@/_lib/schemas"
import { contains, paginated, parseListQuery } from "@/_lib/pagination"
import type { Prisma } from "@/generated/prisma/client"

const SORT_FIELDS = ["name", "email", "role", "salary", "hireDate", "workShift"] as const
const WORK_SHIFTS = ["morning", "afternoon", "night", "full"] as const
type WorkShiftFilter = typeof WORK_SHIFTS[number]

export async function GET(req: Request) {
    try {
        const { companyId, role } = await requireAccess("employees.read")
        const showSalary = can(role, "employees.salary")
        const fields = showSalary ? SORT_FIELDS : SORT_FIELDS.filter(field => field !== "salary")
        const query = parseListQuery(req, { fields, default: "name" })
        // Turno desconhecido é ignorado, como os outros parâmetros inválidos da listagem
        const shiftParam = new URL(req.url).searchParams.get("workShift")
        const workShift = WORK_SHIFTS.find(shift => shift === shiftParam) as WorkShiftFilter | undefined

        const where: Prisma.EmployeeWhereInput = {
            companyId,
            ...(workShift ? { workShift } : {}),
            ...(query.q ? {
                OR: [
                    { name: contains(query.q) },
                    { email: contains(query.q) },
                    { role: contains(query.q) },
                ],
            } : {}),
        }

        const db = getDb()
        const [employees, total] = await Promise.all([
            db.employee.findMany({
                where,
                orderBy: [{ [query.sortBy]: query.order }, { id: "asc" }],
                skip: query.skip,
                take: query.pageSize,
            }),
            db.employee.count({ where }),
        ])
        return NextResponse.json(paginated(employees.map(employee => toEmployee(employee, { showSalary })), total, query))
    } catch (error) {
        return handleError(error)
    }
}

export async function POST(req: Request) {
    try {
        const { companyId } = await requireAccess("employees.write")
        const data = await parseBody(req, employeeSchema)
        const employee = await getDb().employee.create({ data: { ...data, companyId } })
        return NextResponse.json(toEmployee(employee), { status: 201 })
    } catch (error) {
        return handleError(error)
    }
}