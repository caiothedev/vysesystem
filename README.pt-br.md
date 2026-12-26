# VYSESYSTEM - ᴘᴛ

O Vysesystem é um projeto de **PDV (Ponto de Venda)** e **CRM (Gestão de Relacionamento com Clientes e Negócios)** criado sem fins lucrativos, com o objetivo principal de aprimorar habilidades técnicas e de design no ecossistema React + Next.js, Electron, Prisma, React Native e TanStack Query.

Está disponível em três plataformas:

- **Web** (`apps/web`): painel completo no navegador, além da API usada pelos outros apps.
- **Desktop** (`apps/desktop`): app de caixa para Windows, macOS e Linux, feito com Electron.
- **Mobile** (`apps/mobile`): app com Expo para acompanhar a loja pelo celular.

O sistema simula funcionalidades comuns de um PDV, como listagem de produtos e interfaces organizadas, priorizando experiência do usuário, responsividade e organização de código.

## Capturas de Telas

<table>
  <tr>
    <td width="50%" align="center"><b>Caixa (PDV)</b><br /><img src="./docs/screenshots/pdv.png" alt="Caixa com um pedido em andamento" width="100%" /></td>
    <td width="50%" align="center"><b>Vendas</b><br /><img src="./docs/screenshots/vendas.png" alt="Painel de desempenho de vendas" width="100%" /></td>
  </tr>
  <tr>
    <td width="50%" align="center"><b>Pedidos</b><br /><img src="./docs/screenshots/pedidos.png" alt="Lista de pedidos" width="100%" /></td>
    <td width="50%" align="center"><b>Clientes</b><br /><img src="./docs/screenshots/clientes.png" alt="Cadastro de clientes" width="100%" /></td>
  </tr>
  <tr>
    <td width="50%" align="center"><b>Login</b><br /><img src="./docs/screenshots/login.png" alt="Tela de login" width="100%" /></td>
    <td width="50%" align="center"><b>Cadastro</b><br /><img src="./docs/screenshots/cadastro.png" alt="Tela de cadastro" width="100%" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Configurações</b><br /><img src="./docs/screenshots/configuracoes.png" alt="Configurações da conta" width="50%" /></td>
  </tr>
</table>

## Dependências

Desenvolvido com as seguintes tecnologias:

- **[Next.js](https://nextjs.org)** – v15.5
- **[React](https://react.dev)** – ^19.0.0  
- **[TypeScript](https://www.typescriptlang.org)** – ^5.x  
- **[Tailwind CSS](https://tailwindcss.com)** – ^4.x
- **[React Hook Form](https://react-hook-form.com)** – ^7.57.x
- **[Zod](https://zod.dev)** - ^4
- **[Prisma ORM](https://www.prisma.io)** – ^7.x + Postgres
- **[TanStack Query](https://tanstack.com/query)** – ^5.x
- **[Electron](https://www.electronjs.org)** – ^45

## Objetivo

Este projeto foi criado sem fins lucrativos, com o intuito de aprimorar minhas habilidades em:

- Registro de usuarios e serviço de login
- Estruturação de interaces com Next.JS
- Construção de telas modernas e responsivas
- Validação de formulário com Zod e React Hook Form
- Animações e transições com React
- Listagem de Produtos
- Escrita de código tipado e consistente com TypeScript

## Configuração

Requisitos: **Node.js 22** (veja `.nvmrc`) e **npm 10+**.

```bash
npm install
```

Todas as variáveis de ambiente do monorepo ficam num único `.env` na raiz do repositório, lido pelo app web (Next.js, Prisma, seed) e pelo desktop. Copie `.env.example` para `.env` (`cp .env.example .env`) e defina:

- `AUTH_SECRET`: assina o cookie de sessão (obrigatória em produção; gere com `openssl rand -hex 32`).
- `DATABASE_URL`: URL de um banco Postgres.
- `REDIS_URL` (opcional): Redis para o rate limiting das rotas de API; sem ele, o limite fica na memória do processo.
- `APP_URL`: URL pública do app, usada no link de recuperação de senha (obrigatória em produção; em desenvolvimento usa a origem da requisição).
- `RESEND_API_KEY` e `MAIL_FROM`: envio de e-mails pelo [Resend](https://resend.com). `MAIL_FROM` precisa ser de um domínio verificado no Resend (ex.: `Vysesystem <nao-responda@seudominio.com.br>`).
- `FISCAL_PROVIDER`, `FOCUS_NFE_TOKEN` e `FOCUS_NFE_ENVIRONMENT`: emissão de NFC-e (veja abaixo).

**Recuperação de senha:** `/forgot-password` gera um link com token de uso único que vale 30 minutos. O e-mail sai pelo Resend quando `RESEND_API_KEY` e `MAIL_FROM` estão definidas (veja `apps/web/src/_lib/mail.ts`). Sem elas, em desenvolvimento o link aparece no terminal do `npm run dev`, e em produção nada é enviado.

Os dados ficam num Postgres acessado com Prisma. Para desenvolvimento, a forma mais simples é rodar `npx prisma dev --detach` dentro de `apps/web` (sobe um Postgres local e imprime a URL `postgres://...` para usar como `DATABASE_URL`); um Postgres via Docker ou instalado na máquina também funciona. Com a URL configurada, crie as tabelas e os dados de demonstração:

```bash
npm run db:migrate --workspace=vysesystem-web   # aplica as migrações (em produção: db:deploy)
npm run db:seed --workspace=vysesystem-web      # dados de demonstração
```

Depois é só entrar com o usuário `caio` e a senha `12345678`.  Contas novas criadas em `/register` já ganham uma empresa própria, como proprietárias (senha com no mínimo 8 caracteres).

### NFC-e (nota fiscal de consumidor eletrônica)

Vendas concluídas podem receber NFC-e (modelo 65) pelos detalhes do pedido, pelo modal "Venda concluída" do PDV e pelo caixa do desktop. Ela precisa dos dados fiscais da empresa (CNPJ, inscrição estadual, UF e regime tributário, nas configurações da empresa) e do NCM, CFOP e situação de ICMS de cada produto (no cadastro do produto, em "Tributação"); a API lista o que falta antes de enviar qualquer coisa.

- **Provedor:** com `FISCAL_PROVIDER` vazio (ou `simulado`), as notas são simuladas: autorizadas na hora, com chave de acesso no formato oficial, em homologação e sem valor fiscal. Em produção, a emissão só funciona com um provedor definido. Com `FISCAL_PROVIDER=focusnfe`, as notas saem pela API da [Focus NFe](https://focusnfe.com.br) com o `FOCUS_NFE_TOKEN`; `FOCUS_NFE_ENVIRONMENT=producao` troca a homologação pela produção. O certificado digital, o CSC e a numeração ficam no painel da Focus.
- **Regras:** uma NFC-e por venda; uma tentativa rejeitada pode ser reenviada; nota que ficou "em processamento" (provedor sem resposta) se resolve com "Consultar situação". O cancelamento pede justificativa de 15 a 255 caracteres e vale por 30 minutos depois da autorização. Venda com NFC-e autorizada só é cancelada depois da nota.
- **Ainda não coberto:** emissão em contingência (offline), ICMS com imposto destacado (só CSOSN 102/103/300/400/500 e CST 40/41/60), nota de devolução (NF-e) para as devoluções de itens e o QR Code oficial no cupom impresso (o DANFE do provedor tem). A integração com a Focus segue a documentação pública dela, mas foi testada só com respostas gravadas, não com a API de verdade.

O código fica em `apps/web/src/_lib/invoices/` (regras, provedores e serviço) e as rotas em `apps/web/src/app/api/sales/[id]/invoice/`.

### Vendas, estoque e financeiro

- **Código de barras:** produtos aceitam EAN-8, UPC-A, EAN-13 ou GTIN-14, único por empresa; o PDV encontra o produto ao bipar.
- **Quantidade fracionada:** produtos vendidos em unidades como `KG`, `G`, `L`, `ML` e `M` aceitam até 3 casas decimais; os demais, só números inteiros.
- **Limite de desconto:** cada empresa define o desconto máximo por venda nas configurações dela (de 0 a 50%, 50% por padrão). Vale para todos os papéis, inclusive nas vendas sem conexão.
- **Venda duplicada:** `POST /api/sales` aceita uma `idempotencyKey` (UUID). Repetir a requisição com a mesma chave devolve a venda já criada.
- **Estoque mínimo:** produtos no mínimo ou abaixo dele aparecem no aviso do menu e no filtro "Estoque baixo".
- **Importação de produtos:** CSV (modelo no próprio diálogo) ou o XML da NF-e do fornecedor, sempre com prévia. O XML também pode registrar a entrada de mercadoria e transformar as duplicatas em contas a pagar. A planilha nunca muda o estoque de produtos já cadastrados.
- **Fiado:** forma de pagamento que exige cliente e gera uma conta a receber, com vencimento padrão em 30 dias. O limite de fiado do cliente só pode ser alterado por gerente e proprietário.
- **Contas a pagar e a receber:** `/dashboard/finance`, com baixa parcial, estorno e, em dinheiro, a movimentação no caixa aberto.
- **Lucro:** `/dashboard/profit` mostra faturamento, custo das mercadorias, despesas e lucro do mês. O custo é gravado em cada venda; as vendas anteriores a isso usam o custo atual do produto como estimativa.

### Papéis

Cada membro de uma empresa tem um papel, conferido em todas as rotas da API (a tabela completa fica em `apps/web/src/_lib/permissions.ts`):

| Papel | Pode |
| --- | --- |
| `OWNER` (proprietário) | Tudo, inclusive editar a empresa e gerenciar os membros (`/api/company/members`) |
| `MANAGER` (gerente) | Produtos, estoque, entradas de mercadoria, fornecedores, colaboradores (com salário), cancelar vendas e NFC-e, devolver itens, contas a pagar e a receber, limite de fiado, relatórios, auditoria e os caixas de todos |
| `CASHIER` (caixa) | Vender, emitir NFC-e, concluir vendas pendentes, cadastrar e editar clientes, receber fiado, ver produtos e colaboradores (sem salário) e operar o próprio caixa |

Bancos que existiam antes dos papéis: na migração, todos os membros viram `OWNER` (antes todos podiam tudo). A migração `20261207000000_roles_stock_cash` também renumera as vendas por empresa, em ordem cronológica.

> Banco criado antes das migrações estarem no repositório? Marque a inicial como aplicada e depois aplique as novas:
> `npx prisma migrate resolve --applied 20261030000000_init` e `npm run db:deploy` (ambos dentro de `apps/web`).

### App desktop

O desktop não acessa o banco: ele consome a API do app web. `npm run dev` inicia juntos o web, o desktop e o mobile. Para rodar o desktop separadamente, inicie o web com `npm run dev:web` e abra o caixa em outro terminal:

```bash
npm run dev:desktop
```

Por padrão ele usa `http://localhost:3000`. Para apontar para outro servidor, ajuste `MAIN_VITE_API_URL` no `.env` da raiz, ou defina `VYSE_API_URL` ao abrir o app. Detalhes em [`apps/desktop/README.pt-br.md`](./apps/desktop/README.pt-br.md).

## Scripts disponíveis

Execute na raiz do repositório:

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Sobe juntos os apps web, desktop (Electron) e mobile (Expo) em modo desenvolvimento; o desktop espera o web na porta 3000 |
| `npm run dev:web` | Sobe só o app web |
| `npm run dev:desktop` | Abre só o app desktop (Electron) em modo desenvolvimento; precisa do web rodando |
| `npm run dev:mobile` | Sobe o Expo (app mobile) |
| `npm run build` | Build de produção do app web |
| `npm run start` | Executa o build gerado do app web |
| `npm run build:desktop` | Compila o app desktop em `apps/desktop/out` |
| `npm run dist:desktop` | Gera o instalador do desktop para o sistema atual em `apps/desktop/release` |
| `npm run lint` | Lint de todos os workspaces |
| `npm run typecheck` | Checagem de tipos de todos os workspaces |
| `npm run test` | Testes unitários (Vitest, sem banco) |
| `npm run test:integration` | Testes de integração das rotas de API contra o Postgres de `DATABASE_URL` |
| `npm run test:e2e` | Testes de ponta a ponta (Playwright): cadastro, login, troca de senha, caixa, venda com pagamento dividido, devolução, cupom, NFC-e, importação de produtos, fiado e troca de empresa |
| `npm run check` | Lint + typecheck + testes unitários |

Os testes de integração apagam todas as tabelas a cada teste, por isso só rodam se o nome do banco terminar em `_test` (ex.: `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_test`). Aplique as migrações nele antes com `npm run db:deploy --workspace=vysesystem-web`.

Os testes E2E sobem o app na porta 3100 (`next dev` localmente, `next start` no CI, que por isso roda `npm run build` antes) e recriam os dados de demonstração a cada execução, por isso só rodam se o nome do banco terminar em `_e2e`:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_e2e npm run db:deploy --workspace=vysesystem-web
npx playwright install chromium   # uma vez, dentro de apps/web (ou use E2E_CHANNEL=chrome para o Chrome já instalado)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_e2e npm run test:e2e
```

Scripts do banco (rode com `--workspace=vysesystem-web`):

| Comando | O que faz |
| --- | --- |
| `npm run db:migrate` | Cria/aplica migrações a partir de `prisma/schema.prisma` (desenvolvimento) |
| `npm run db:deploy` | Aplica as migrações existentes (produção) |
| `npm run db:seed` | Popula o banco com os dados de demonstração |
| `npm run db:reset` | Apaga o banco, reaplica as migrações e roda o seed |
| `npm run db:generate` | Gera o Prisma Client (já roda no `npm install` e no `build`) |
| `npm run db:studio` | Abre o Prisma Studio |

by caiothedev<br />
#vysesystem #pdv #crm #erp #nextjs #electron #reactnative #react #zod #ts #js