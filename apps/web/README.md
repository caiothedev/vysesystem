# VYSESYSTEM (WEB) - ᴇɴ

The VYSESYSTEM web app, built with Next.js and React. Besides the website and the dashboard, it owns the API (`/api/*`) and the database (Prisma + Postgres), which the desktop and mobile apps consume.

## Running

At the monorepo root:

```bash
npm install
npm run dev:web   # web only; `npm run dev` starts the web and desktop apps together
```

Setting up the `.env` and the database is covered in the [root README](../../README.md#setup).

## Organization

- `src/app/`: App Router routes
  - `page.tsx`, `(useful)/`: landing page and institutional pages (`/why`, `/careers`, `/terms`...)
  - `(auth)/`: login, sign-up and password recovery
  - `dashboard/`: the dashboard (cash register, sales, orders, registries, fiscal, settings)
  - `api/`: the API routes
  - `globals.css`: the color tokens and utilities described in [DESIGN](../../DESIGN.en.md)
- `src/_components/<Area>Ui/`: components for each area (e.g. `PosUi`, `SalesUi`), plus `Modals/` and `Sidebar.tsx`
- `src/_hooks/use-*.ts`: TanStack Query hooks and utilities
- `src/_contexts/`: authentication and the TanStack Query provider
- `src/_lib/`: server code (database access, authentication, permissions, serializers, NFC-e in `invoices/`)
- `prisma/`: schema, migrations and seed
- `src/__tests__/`, `tests/integration/` and `e2e/`: unit, integration and end-to-end tests

Domain types come from `@vysesystem/types`, schemas from `@vysesystem/schemas` and HTTP calls from `@vysesystem/api-client`, the same packages used by the desktop app.

by caiothedev<br />
#web