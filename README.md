# VYSESYSTEM - ᴇɴ

Vysesystem is a non-profit **POS (Point of Sale)** and **CRM (Customer Relationship and Business Management)** project, created primarily to enhance technical and design skills within the React + Next.js, Electron, Prisma, React Native, and TanStack Query ecosystem.

It is available on three platforms:

- **Web** (`apps/web`): the full dashboard in the browser, plus the API used by the other apps.
- **Desktop** (`apps/desktop`): a cash register app for Windows, macOS and Linux, built with Electron, that keeps selling without a connection.
- **Mobile** (`apps/mobile`): an Expo app to keep track of the store from your phone.

The system simulates features common to a POS, such as product listings and organized interfaces, prioritizing user experience, responsiveness and code organization.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center"><b>Cash register (POS)</b><br /><img src="./docs/screenshots/pdv.png" alt="Cash register with an order in progress" width="100%" /></td>
    <td width="50%" align="center"><b>Sales</b><br /><img src="./docs/screenshots/vendas.png" alt="Sales performance dashboard" width="100%" /></td>
  </tr>
  <tr>
    <td width="50%" align="center"><b>Orders</b><br /><img src="./docs/screenshots/pedidos.png" alt="Order list" width="100%" /></td>
    <td width="50%" align="center"><b>Clients</b><br /><img src="./docs/screenshots/clientes.png" alt="Client registry" width="100%" /></td>
  </tr>
  <tr>
    <td width="50%" align="center"><b>Login</b><br /><img src="./docs/screenshots/login.png" alt="Login screen" width="100%" /></td>
    <td width="50%" align="center"><b>Sign-up</b><br /><img src="./docs/screenshots/cadastro.png" alt="Sign-up screen" width="100%" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Settings</b><br /><img src="./docs/screenshots/configuracoes.png" alt="Account settings" width="50%" /></td>
  </tr>
</table>

## Dependencies

Built with the following technologies:

- **[Next.js](https://nextjs.org)** – v15.5
- **[React](https://react.dev)** – ^19.0.0  
- **[TypeScript](https://www.typescriptlang.org)** – ^5.x  
- **[Tailwind CSS](https://tailwindcss.com)** – ^4.x
- **[React Hook Form](https://react-hook-form.com)** – ^7.57.x
- **[Zod](https://zod.dev)** - ^4
- **[Prisma ORM](https://www.prisma.io)** – ^7.x + Postgres
- **[TanStack Query](https://tanstack.com/query)** – ^5.x
- **[Electron](https://www.electronjs.org)** – ^45

## Goal

This project was created on a non-profit basis, with the aim of improving my skills in:

- User registration and login service
- Structuring interfaces with Next.JS
- Building modern, responsive screens
- Form validation with Zod and React Hook Form
- Animations and transitions with React
- Product listings
- Writing typed, consistent code with TypeScript

## Setup

Requirements: **Node.js 22** (see `.nvmrc`) and **npm 10+**.

```bash
npm install
```

All environment variables of the monorepo live in a single `.env` file at the repository root, read by the web app (Next.js, Prisma, seed) and by the desktop app. Copy `.env.example` to `.env` (`cp .env.example .env`) and set:

- `AUTH_SECRET`: signs the session cookie (required in production; generate one with `openssl rand -hex 32`).
- `DATABASE_URL`: URL of a Postgres database.
- `REDIS_URL` (optional): Redis for rate limiting the API routes; without it, the limit is kept in the process memory.
- `APP_URL`: public URL of the app, used in the password recovery link (required in production; in development the request origin is used).
- `RESEND_API_KEY` and `MAIL_FROM`: sending e-mails through [Resend](https://resend.com). `MAIL_FROM` must belong to a domain verified in Resend (e.g. `Vysesystem <nao-responda@seudominio.com.br>`).
- `FISCAL_PROVIDER`, `FOCUS_NFE_TOKEN` and `FOCUS_NFE_ENVIRONMENT`: NFC-e issuing (see below).

**Password recovery:** `/forgot-password` generates a link with a single-use token valid for 30 minutes. The e-mail is sent through Resend when `RESEND_API_KEY` and `MAIL_FROM` are set (see `apps/web/src/_lib/mail.ts`). Without them, in development the link shows up in the `npm run dev` terminal, and in production nothing is sent.

Data lives in a Postgres database accessed with Prisma. For development, the simplest way is to run `npx prisma dev --detach` inside `apps/web` (it starts a local Postgres and prints the `postgres://...` URL to use as `DATABASE_URL`); a Postgres via Docker or installed on the machine also works. With the URL configured, create the tables and the demo data:

```bash
npm run db:migrate --workspace=vysesystem-web   # applies the migrations (in production: db:deploy)
npm run db:seed --workspace=vysesystem-web      # demo data
```

Then just sign in with the user `caio` and the password `12345678`.  New accounts created at `/register` get their own company right away, as its owner (password with at least 8 characters).

### NFC-e (consumer electronic invoice)

Completed sales can get an NFC-e (model 65) from the order details, from the "Venda concluída" dialog in the POS and from the desktop cash register. It needs the company's fiscal data (CNPJ, state registration, UF and tax regime, in the company settings) and each product's NCM, CFOP and ICMS situation (in the product form, under "Tributação"); the API lists what is missing before sending anything.

- **Provider:** with `FISCAL_PROVIDER` empty (or `simulado`), invoices are simulated: authorized on the spot with an access key in the official format, in the homologation environment, with no fiscal value. Production refuses to run without an explicit provider. With `FISCAL_PROVIDER=focusnfe`, invoices go through the [Focus NFe](https://focusnfe.com.br) API using `FOCUS_NFE_TOKEN`; `FOCUS_NFE_ENVIRONMENT=producao` switches from homologation to production. The digital certificate, the CSC and the numbering are set up in the Focus panel.
- **Rules:** one NFC-e per sale; a rejected attempt can be sent again; an invoice left "processing" (provider timeout) is resolved with "Consultar situação". Cancelling requires a 15–255 character justification and is allowed for 30 minutes after authorization. A sale with an authorized NFC-e can only be cancelled after its invoice.
- **Not covered yet:** contingency (offline) issuing, ICMS with highlighted tax (only CSOSN 102/103/300/400/500 and CST 40/41/60), return invoices (NF-e) for item returns, and the official QR Code on the printed receipt (the provider's DANFE has it). The Focus integration follows its public documentation but was only tested against recorded responses, not the live API.

The code lives in `apps/web/src/_lib/invoices/` (rules, providers and service) and the routes in `apps/web/src/app/api/sales/[id]/invoice/`.

### Sales, stock and finance

- **Barcode:** products accept an EAN-8, UPC-A, EAN-13 or GTIN-14, unique per company; the POS finds the product by scanning it.
- **Fractional quantities:** products sold in units such as `KG`, `G`, `L`, `ML` and `M` accept up to 3 decimal places; the others only whole numbers.
- **Discount limit:** each company sets the maximum discount per sale in its settings (0 to 50%, 50% by default). It applies to every role, including on offline sales.
- **Duplicate sales:** `POST /api/sales` accepts an `idempotencyKey` (UUID). Repeating a request with the same key returns the sale already created.
- **Minimum stock:** products at or below their minimum show up in the sidebar badge and in the "Estoque baixo" (Low stock) filter.
- **Product import:** CSV (template in the dialog) or the supplier's NF-e XML, always with a preview. The XML can also record the goods receipt and turn its installments into payables. The spreadsheet never changes the stock of existing products.
- **Store credit (fiado):** a payment method that requires a client and creates a receivable, due in 30 days by default. The client's credit limit can only be changed by managers and owners.
- **Payables and receivables:** `/dashboard/finance`, with partial payments, reversal and, for cash, the movement in the open cash register.
- **Profit:** `/dashboard/profit` shows the month's revenue, cost of goods, expenses and profit. The cost is recorded on each sale; sales from before that use the product's current cost as an estimate.

### Roles

Each member of a company has a role, checked on every API route (the full table is in `apps/web/src/_lib/permissions.ts`):

| Role | Can |
| --- | --- |
| `OWNER` (owner) | Everything, including editing the company and managing its members (`/api/company/members`) |
| `MANAGER` (manager) | Products, stock, goods receipts, suppliers, employees (with salary), cancelling sales and NFC-e, item returns, payables and receivables, credit limits, reports, audit log and everyone's cash registers |
| `CASHIER` (cashier) | Selling, issuing the NFC-e, completing pending sales, registering and editing clients, receiving store credit, viewing products and employees (without salary) and operating their own cash register |

Databases that existed before roles: in the migration, every member becomes `OWNER` (before, everyone could do everything). The `20261207000000_roles_stock_cash` migration also renumbers sales per company, in chronological order.

> Database created before the migrations were in the repository? Mark the initial one as applied and then apply the new ones:
> `npx prisma migrate resolve --applied 20261030000000_init` and `npm run db:deploy` (both inside `apps/web`).

### Desktop app

The desktop app does not access the database: it consumes the web app's API. `npm run dev` starts the web, desktop and mobile apps together. To run the desktop separately, start the web app with `npm run dev:web` and open the cash register in another terminal:

```bash
npm run dev:desktop
```

By default it uses `http://localhost:3000`. To point it to another server, adjust `MAIN_VITE_API_URL` in the root `.env`, or set `VYSE_API_URL` when opening the app. Details in [`apps/desktop/README.md`](./apps/desktop/README.md).

## Available scripts

Run at the repository root:

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the web, desktop (Electron) and mobile (Expo) apps together in development mode; the desktop waits for the web app on port 3000 |
| `npm run dev:web` | Starts only the web app |
| `npm run dev:desktop` | Opens only the desktop app (Electron) in development mode; needs the web app running |
| `npm run dev:mobile` | Starts Expo (mobile app) |
| `npm run build` | Production build of the web app |
| `npm run start` | Runs the generated build of the web app |
| `npm run build:desktop` | Compiles the desktop app into `apps/desktop/out` |
| `npm run dist:desktop` | Generates the desktop installer for the current OS in `apps/desktop/release` |
| `npm run lint` | Lint of all workspaces |
| `npm run typecheck` | Type checking of all workspaces |
| `npm run test` | Unit tests (Vitest, no database) |
| `npm run test:integration` | Integration tests of the API routes against the Postgres in `DATABASE_URL` |
| `npm run test:e2e` | End-to-end tests (Playwright): sign-up, login, password change, cash register, split-payment sale, return, receipt, NFC-e, product import, store credit and company switching |
| `npm run check` | Lint + typecheck + unit tests |

The integration tests wipe every table on each test, so they only run if the database name ends in `_test` (e.g. `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_test`). Apply the migrations to it first with `npm run db:deploy --workspace=vysesystem-web`.

The E2E tests start the app on port 3100 (`next dev` locally, `next start` in CI, so run `npm run build` first there) and recreate the demo data before each run, so they only run if the database name ends in `_e2e`:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_e2e npm run db:deploy --workspace=vysesystem-web
npx playwright install chromium   # once, inside apps/web (or set E2E_CHANNEL=chrome to use the installed Chrome)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/vysesystem_e2e npm run test:e2e
```

Database scripts (run with `--workspace=vysesystem-web`):

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Creates/applies migrations from `prisma/schema.prisma` (development) |
| `npm run db:deploy` | Applies the existing migrations (production) |
| `npm run db:seed` | Fills the database with the demo data |
| `npm run db:reset` | Drops the database, reapplies the migrations and runs the seed |
| `npm run db:generate` | Generates the Prisma Client (already runs on `npm install` and `build`) |
| `npm run db:studio` | Opens Prisma Studio |

by caiothedev<br />
#vysesystem #pdv #crm #erp #nextjs #electron #reactnative #react #zod #ts #js