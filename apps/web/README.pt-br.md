# VYSESYSTEM (WEB) - ᴘᴛ

Aplicação web do VYSESYSTEM, feita com Next.js e React. Além do site e do painel, ela é dona da API (`/api/*`) e do banco de dados (Prisma + Postgres), que o desktop e o mobile consomem.

## Rodando

Na raiz do monorepo:

```bash
npm install
npm run dev:web   # só o web; `npm run dev` sobe o web e o desktop juntos
```

A preparação do `.env` e do banco está no [README da raiz](../../README.pt-br.md#configuração).

## Organização

- `src/app/`: rotas do App Router
  - `page.tsx`, `(useful)/`: landing page e páginas institucionais (`/why`, `/careers`, `/terms`...)
  - `(auth)/`: login, cadastro e recuperação de senha
  - `dashboard/`: o painel (caixa, vendas, pedidos, cadastros, fiscal, configurações)
  - `api/`: as rotas da API
  - `globals.css`: os tokens de cor e utilitários descritos no [DESIGN](../../DESIGN.pt-br.md)
- `src/_components/<Área>Ui/`: componentes de cada área (ex.: `PosUi`, `SalesUi`), além de `Modals/` e `Sidebar.tsx`
- `src/_hooks/use-*.ts`: hooks do TanStack Query e utilitários
- `src/_contexts/`: autenticação e o provider do TanStack Query
- `src/_lib/`: código do servidor (acesso ao banco, autenticação, permissões, serializers, NFC-e em `invoices/`)
- `prisma/`: schema, migrations e seed
- `src/__tests__/`, `tests/integration/` e `e2e/`: testes unitários, de integração e end-to-end

Os tipos de domínio vêm de `@vysesystem/types`, os schemas de `@vysesystem/schemas` e as chamadas HTTP de `@vysesystem/api-client`, os mesmos pacotes usados pelo desktop.

by caiothedev<br />
#web