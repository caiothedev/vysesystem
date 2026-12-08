# CONTRIBUTING - ᴇɴ

Thank you for your interest in contributing! Vysesystem is a non-profit study project, so any contribution, from text corrections to new screens, is welcome.

## Table of contents

- [Code of conduct](#code-of-conduct)
- [How can I contribute?](#how-can-i-contribute)
- [Setting up the environment](#setting-up-the-environment)
- [Monorepo structure](#monorepo-structure)
- [Workflow](#workflow)
- [Code standards](#code-standards)
- [Commits](#commits)
- [Pull requests](#pull-requests)
- [Security](#security)

## Code of conduct

Be respectful and constructive. Criticism is about the code, never about the person. Offensive or discriminatory behavior is not tolerated.

## How can I contribute?

- **Report bugs**: open an issue using the *Bug* template, with steps to reproduce.
- **Suggest features**: open an issue with the *Funcionalidade* (feature) template and describe the problem it solves.
- **Submit code**: pick an open issue (or open one), comment that you are going to work on it and send a pull request.
- **Improve the documentation**: the README, code comments and the web app's `/documentation` page count too.

For large changes (a new screen, swapping a library, an architecture change), open an issue first to align on the idea.

## Setting up the environment

Requirements:

- **Node.js 22** (the version is in `.nvmrc`; with nvm, run `nvm use`)
- **npm 10+**
- For the mobile app: the **Expo Go** app on your phone, or an Android emulator / iOS simulator
- For the desktop app: nothing but Node; `npm install` already downloads Electron

Step by step:

```bash
git clone https://github.com/caiothedev/vysesystem.git
cd vysesystem
npm install
cp .env.example .env
```

All variables live in this single `.env` at the root (the web and desktop apps read it). Fill in `AUTH_SECRET` (generate it with `openssl rand -hex 32`) and `DATABASE_URL` with the URL of a Postgres database (for development, `npx prisma dev --detach` inside `apps/web` starts a local one and prints the URL). `REDIS_URL` is optional. Then prepare the database:

```bash
npm run db:migrate --workspace=vysesystem-web
npm run db:seed --workspace=vysesystem-web
```

Run the app you are going to change:

```bash
npm run dev           # web at http://localhost:3000 + desktop (Electron), which opens once the web app is up
npm run dev:web       # web only
npm run dev:desktop   # desktop only (consumes the web API: keep `npm run dev:web` running)
npm run dev:mobile    # mobile via Expo
```

> Always install dependencies from the repository **root**. Running `npm install` inside `apps/*` creates a second `node_modules` and a `package-lock.json` that must not be committed.

## Monorepo structure

```
apps/web             Next.js: landing page, authentication, documentation, dashboard and the API
apps/desktop         Electron: cash register app for Windows, macOS and Linux, client of the web API
apps/mobile          Expo: app with tab navigation
packages/types       @vysesystem/types: shared domain types
packages/schemas     @vysesystem/schemas: Zod schemas (API and form validation)
packages/api-client  @vysesystem/api-client: HTTP calls to the API, used by the web and desktop apps
```

- **Domain types** (client, product, sale, user...) live in `packages/types/src` and are imported from `@vysesystem/types` in the apps. When you create a new type, export it in `packages/types/src/index.ts`.
- **Validation and API calls** are shared: a new schema goes in `packages/schemas/src/index.ts`, and a new API route gets its function in `packages/api-client/src`, exported in `index.ts`. That way the web and desktop apps use the same code.
- **Dependencies** of an app are added in its own workspace:

  ```bash
  npm install <package> --workspace=vysesystem-web
  ```

  ```bash
  npx expo install <package>   # inside apps/mobile, to keep versions compatible with Expo
  ```

- In the desktop app, see the organization in [`apps/desktop/README.md`](./apps/desktop/README.md): the main process (`src/main`) is the only one that talks to the network and the system; the page (`src/renderer`) only accesses what the preload exposes in `window.vyse`.
- In the web app, follow the organization of `apps/web/src` described in [`apps/web/README.md`](./apps/web/README.md): components in `_components/<Area>Ui/`, hooks in `_hooks/use-*.ts`, utilities in `_lib/`.
- **Database:** the schema lives in `apps/web/prisma/schema.prisma`. When you change it, generate the migration with `npm run db:migrate --workspace=vysesystem-web -- --name <description>` and commit the `apps/web/prisma/migrations/` folder. Database access lives in the `app/api` routes (through `getDb()` from `_lib/db.ts`, always filtering by the active company and checking the role with `requireAccess("<permission>")`, from `_lib/api.ts`), validation in `@vysesystem/schemas`, the conversion of Prisma models in `_lib/serializers.ts`, the front end's HTTP calls in `@vysesystem/api-client` and the TanStack Query hooks in `_hooks/use-*.ts`.

## Workflow

1. Fork the repository (or create a branch, if you have access to the repository).
2. Create a branch from `main` with a descriptive name:
   - `feat/tela-de-vendas`
   - `fix/login-redirect`
   - `docs/contributing`
3. Make your changes in small, focused commits.
4. Before submitting, run at the root:

   ```bash
   npm run check
   ```

   ```bash
   npm run build
   ```

5. Open the pull request against `main`.

## Code standards

- **TypeScript everywhere**, with `strict` on. Avoid `any`; prefer `unknown` and narrow the type.
- **4-space indentation**, no semicolons, double quotes (`.editorconfig` takes care of the basics).
- **Components** in PascalCase (`ModalAddClient.tsx`); **hooks** in kebab-case with the `use-` prefix (`use-clock.ts`).
- **Styles** with Tailwind classes; use `cn()` from `@/_lib/utils` to combine conditional classes.
- **Forms** with React Hook Form + Zod.
- **Interface text in Portuguese** (pt-BR).
- Don't leave unused imports or variables; the linter flags them.
- Responsive interfaces: check your change on phone and desktop screens.

## Commits

We use [Conventional Commits](https://www.conventionalcommits.org/en/), in Portuguese:

```
<type>(<optional scope>): <description in the imperative>
```

| Type | When to use |
| --- | --- |
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no behavior change |
| `refactor` | Code change that neither adds a feature nor fixes a bug |
| `chore` | Configuration, dependencies, build, CI |

Examples:

```
feat(web): adiciona filtro por data na tela de vendas
fix(mobile): corrige navegação da aba de pedidos
chore: atualiza next para 15.3.4
```

## Pull requests

- Fill in the template: what changes, why and how to test it.
- Reference the issue (`Closes #12`).
- Include screenshots for visual changes (desktop and mobile).
- Keep the PR focused on one subject; smaller PRs get reviewed faster.
- CI runs `lint`, `typecheck`, the tests (unit, integration and E2E with Playwright, with Postgres) and the `build`: the PR is only merged when everything is green.

## Security

Don't open public issues for vulnerabilities. Contact the maintainer directly on GitHub ([@caiothedev](https://github.com/caiothedev)).

Never commit `.env` files, keys or user data.

by caiothedev<br />
#contributing #vysesystem