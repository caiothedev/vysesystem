export type ApiRequestInit = {
    method?: string
    body?: string
    headers?: Record<string, string>
}

export type ApiResponse = {
    ok: boolean
    status: number
    data: unknown
}

// Quem de fato envia a requisição. Cada app escolhe o seu: o web usa fetch na mesma origem e o desktop
// passa pelo processo principal do Electron, que guarda o cookie de sessão fora do alcance da página
export type Transport = (path: string, init: ApiRequestInit) => Promise<ApiResponse>

export const fetchTransport: Transport = async (path, init) => {
    let res: Response
    try {
        res = await fetch(path, init)
    } catch {
        return { ok: false, status: 0, data: { message: "Sem conexão com o servidor. Confira a internet e tente de novo." } }
    }
    const data = await res.json().catch(() => null)
    return { ok: res.ok, status: res.status, data }
}

let transport: Transport = fetchTransport

export function setTransport(next: Transport) {
    transport = next
}

// Erro da API com o status HTTP; status 0 significa que a requisição não chegou ao servidor (ou ficou sem resposta)
export class ApiError extends Error {
    constructor(message: string, public status: number) {
        super(message)
        this.name = "ApiError"
    }
}

// Sem conexão, ou servidor fora do ar atrás do proxy: repetir mais tarde pode dar certo
export function isUnreachable(error: unknown) {
    return error instanceof ApiError && [0, 502, 503, 504].includes(error.status)
}

// Faz a requisição à API e lança um ApiError com a mensagem do servidor quando a resposta não é 2xx
export async function request<T>(url: string, init?: ApiRequestInit): Promise<T> {
    const res = await transport(url, {
        ...init,
        headers: { "Content-Type": "application/json", ...init?.headers },
    })

    if (!res.ok) {
        const message = (res.data as { message?: string } | null)?.message
        throw new ApiError(message || `Erro ${res.status} ao acessar ${url}`, res.status)
    }
    return res.data as T
}