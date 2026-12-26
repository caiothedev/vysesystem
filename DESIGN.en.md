# DESIGN - ᴇɴ

This document describes the visual language of Vysesystem as it currently exists in the codebase. It serves as a reference for anyone creating new screens (people or AI agents) within the three apps in the monorepo:

| App | Stack | Where the styles live |
| --- | --- | --- |
| Web | Next.js + Tailwind CSS v4 | `apps/web/src/app/globals.css` |
| Desktop (cash register) | Electron + Vite + Tailwind CSS v4 | `apps/desktop/src/renderer/src/styles.css` |
| Mobile | Expo / React Native | no theme of its own yet (uses the `expo-router` default) |

> **Source of truth:** the color tokens live in `globals.css` (web). The desktop app copies the same palette. When you change a token, update both files and this document.

## 1. Principles

1. **Dark and calm.** The interface is entirely dark: near-black backgrounds, surfaces in close grays and white text. There is no light theme today (the "Aparência" (Appearance) screen in Settings is still just a placeholder).
2. **A single accent.** The lilac `--text-head` (`#D6B6FF`) is the only brand color. It appears sparingly: action links, highlighted values, feature icons and the loading spinner. Never use the lilac on large background areas.
3. **Hierarchy by lightness, not by color.** States (hover, active, focus) are indicated by moving one step up the gray scale: `foreground` → `middleground`.
4. **Generous rounded corners.** Controls use `15px`; marketing buttons are pills (`rounded-full`).
5. **Built for the counter.** Large fonts (`18px` in navigation), comfortable click targets and short flows: the user is a shopkeeper operating the cash register.
6. **Everything in Portuguese (pt-BR)**, with a direct, friendly tone ("Eae empresário? Tá interessado né?" on the landing page; a more neutral tone inside the platform).

## 2. Colors

### 2.1 Tokens

Defined as CSS variables in `:root` and exposed to Tailwind through `@theme inline`, so they can be used in two ways: `bg-[var(--foreground)]` (the predominant form in the web app) or `bg-foreground` (the form used in the desktop app).

| Token | Value | Role |
| --- | --- | --- |
| `--background` | `#131313` | Page background, modal background and scrollbar track |
| `--second-background` | `#232323` | Elevated surfaces: feature cards, the cash register side panel, row hover (desktop) |
| `--third-background` | `#211C1F` | Alternative, slightly purplish surface (rarely used; web only) |
| `--foreground` | `#353535` | **Control surface**: default buttons, stat cards, input/table borders, dividers, sidebar hover |
| `--middleground` | `#424242` | **Elevated state**: button hover, input focus, active sidebar item, selected filter, scrollbar thumb |
| `--image-background` | `#2B232B` | Placeholder behind images/avatars |
| `--text` | `white` | Main text |
| `--text-head` | `#D6B6FF` | Brand accent (lilac) |
| `--sub-text` | `#AAA` | Secondary text: captions, descriptions, labels, placeholders, empty states, disabled items |

### 2.2 Page background

The `body` is not flat: it gets a subtle vertical gradient that pulls toward purple at the bottom of the page.

```css
body { background: linear-gradient(var(--background), #191219); }
```

Landing page overlays use the variant `linear-gradient(var(--background), #110D11)` (`.lp-overlay-colorbase`).

### 2.3 Semantic colors

There are no dedicated tokens; Tailwind colors are used directly:

| Use | Class |
| --- | --- |
| Form error message, remove icon | `text-red-400` |
| Loading error / screen alert | `text-red-500` |
| Positive status (e.g. completed sale) | `text-green-500` / `bg-green-500` |
| Warning status (e.g. pending) | `text-yellow-500` |

### 2.4 Floating layer tokens

The shades the landing page used as loose hex values are now tokens (also copied into the desktop app). In new code, don't use loose hex values: if you need a new shade, promote it to a token.

| Token | Value | Role |
| --- | --- | --- |
| `--floating-background` | `#171717` | Dropdown background (e.g. "Empresa" in the landing header) |
| `--floating-hover` | `#292929` | Dropdown item hover |
| `--drawer-background` | `#101010` | Mobile menu drawer |
| `--icon-button` | `#3A3A3A` | Header icon buttons (open/close menu) |
| `--icon-button-hover` | `#444444` | Hover of those buttons |

## 3. Typography

- **Family:** [Geologica](https://fonts.google.com/specimen/Geologica), applied to every element (`* { font-family: var(--font-geologica) }`).
  - Web: loaded with `next/font/google` (variable `--font-geologica`).
  - Desktop: `@fontsource-variable/geologica` (defined as `--font-sans`).
- **Headings** (`h1`–`h6`) have `line-height: 100%`, which keeps large headings compact.
- **`th`** uses normal weight: table headers are not bold.
- The weights used are `normal`, `font-medium` (500) and `font-semibold` (600). Heavy bold (700) only appears on the 404 page.

### Scale

| Role | Size | Responsive | Example |
| --- | --- | --- | --- |
| Display (hero) | `68px` | `46px` ≤768, `32px` ≤640 | "Controle fácil, Cresça rápido." |
| Section title (marketing) | `48px` | `40px` ≤1024, `32px` ≤768 | "Feito para o dia a dia de quem vende." |
| Highlight number | `40px` | `30px` ≤768 | Landing page stats, in `--text-head` |
| Page/screen title (app) | `34px`, `font-medium` | — | "Logar", "Aparência" |
| Modal title | `text-2xl` (24px), `font-semibold` | — | "Adicionar Cliente" |
| KPI value | `text-2xl`, `font-semibold` | — | `StatCard` |
| Card title | `22px` | — | `FeatureCard` |
| Large body / navigation | `18px` | `16px` ≤1024 | Sidebar items, subtitles |
| Body | `16px` | — | Default text |
| Caption / label | `14px` or `text-sm` | — | Form labels, `StatCard` title |
| Field error | `13px` | — | `FormField` |

Header pattern: **title in `--text` + description right below in `--sub-text`, `18px`**.

## 4. Shape, spacing and elevation

### Radii

| Element | Radius |
| --- | --- |
| Inputs, selects, app buttons, KPI cards, sidebar items, filters | `rounded-[15px]` (the system default) |
| Marketing buttons and links, badges, avatars, icon buttons, steppers | `rounded-full` |
| Feature cards (landing / "Por que usar?") | `rounded-[24px]` |
| Modals, dropdowns | `rounded-2xl` (16px) |
| Mobile menu drawer | `rounded-l-[30px]` |

### Borders

- Default thickness: **`border-2`**, color `--foreground`; on hover/focus it moves up to `--middleground`.
- Tables separate rows with `border-t-2 border-[var(--foreground)]`.
- Dividers: a `2px` bar (`h-0.5` / `w-0.5`) in `--middleground`.

### Spacing

- Dashboard content: `p-[18px]` with `gap-[15px]` between blocks.
- Sidebar: fixed `350px` width from `lg` up (a drawer of up to `85vw` below it), `p-[10px]`, items with `gap-[8px]`.
- Landing: progressive horizontal padding `px-6 sm:px-10 md:px-16 lg:px-24 xl:px-32 2xl:px-64` and sections with `py-24` (`py-16` ≤768).
- Card grid: `gap-4` (app) / `gap-6` (marketing).

### Elevation

The system is practically flat; depth comes from the surface color. Shadows only on floating layers:

- `.lp-overlay-shadow` → `box-shadow: 0 0 45px rgba(0,0,0,.25)`
- Dropdowns → `shadow-xl`
- Modal/menu overlays → `rgba(0,0,0,.5)` (`.modal-overlay`, `.nav-mobile-overlay`)

### Layers (z-index)

| Layer | z-index |
| --- | --- |
| Landing overlay | 50 |
| Landing header | 100 (dropdown 110) |
| Mobile drawer | 200–201 |
| Modal | 500 |

## 5. Motion

Two global utilities, always `ease-in-out` and animating `all`:

| Class | Duration | When to use |
| --- | --- | --- |
| `.transition-fast` | 150ms | Controls and forms: inputs, modal buttons, pagination, steppers, opening a modal |
| `.transition-normal` | 300ms | Navigation and layout: sidebar, links, accordion, drawer, feature cards |

Recurring patterns:

- **Modal:** the overlay fades (`opacity-0` → `opacity-100`) and the panel grows from `scale-95` to `scale-100`. When closed, it uses `pointer-events-none` and `inert` (the modal stays mounted, and its fields must not take the focus from the page).
- **Sidebar submenu:** `max-h-0 opacity-0` → `max-h-[500px] opacity-100`.
- **Mobile drawer:** `translate-x-full` → `translate-x-0`.
- **Accordion (FAQ):** the "+" icon rotates 45° (`group-open:rotate-45`); the dropdown chevron rotates 90°.
- **Header logo and icons:** `hover:brightness-75`.
- **Loading:** circular `border-4` spinner in `--middleground` with the top in `--text-head` (`animate-spin`).
- `html { scroll-behavior: smooth; }`

## 6. Iconography and images

- Icons are **inline SVGs in the Lucide style**: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `strokeWidth="2"`, `strokeLinecap/Join="round"`. No icon library is installed: copy the path and use `currentColor` to inherit the text color.
- Sizes: `24–25px` in the sidebar and header, `18–22px` inside buttons and table rows.
- Highlight icon: inside a `size-12 rounded-full bg-[var(--foreground)]` circle with the stroke in `--text-head`.
- Logo: `/logo.png`, `25px` tall.
- Avatars: circular, `25px`, `2px` border in the background color and overlapped with `-ml-2`.

## 7. Components

The recipes below are the actual classes used in the code. Reuse them (or the corresponding component) instead of inventing variations.

### 7.1 Buttons

| Variant | Classes | Where |
| --- | --- | --- |
| **Primary (app)** | `bg-[var(--foreground)] hover:bg-[var(--middleground)] px-4 py-2 rounded-[15px] transition-fast cursor-pointer` | Save, Sign in, pagination |
| **Ghost (app)** | `bg-transparent hover:bg-[var(--foreground)] px-4 py-2 rounded-[15px] transition-fast` | Cancel |
| **Primary (marketing)** | `bg-[var(--foreground)] hover:bg-[var(--middleground)] py-2 px-6 rounded-full transition-normal` | "Registre suas vendas", "Cadastre-se" |
| **Outline (marketing)** | `border-2 border-[var(--foreground)] hover:bg-[var(--foreground)] py-2 px-6 rounded-full transition-normal` | "Ver documentação" |
| **Text link** | `py-1 px-4 rounded-full hover:text-[var(--sub-text)] transition-normal` | Header navigation |
| **Round icon** | `size-7 rounded-full bg-[var(--foreground)] hover:bg-[var(--middleground)]` | Cart +/− steppers |
| **Destructive icon** | `p-1 rounded-full hover:bg-[var(--foreground)]` with a `text-red-400` icon | Remove item |

- **Disabled:** the text becomes `--sub-text` and the cursor goes back to the default (`disabled:text-[var(--sub-text)] disabled:cursor-default enabled:cursor-pointer`).
- **Loading:** swap the label ("Salvar" → "Salvando") and disable the button.
- Actions are right-aligned in modals (`flex justify-end gap-3`), with the ghost button before the primary one.

### 7.2 Form fields

Use `fieldClass` and the `FormField` wrapper from `apps/web/src/_components/Modals/FormField.tsx`:

```ts
export const fieldClass =
  "w-full px-3 py-2 border-2 border-[var(--foreground)] focus:border-[var(--middleground)] rounded-[15px] outline-none bg-transparent transition-fast"
```

- Label above the field in `14px` / `--sub-text`; error below in `13px` / `text-red-400` with `role="alert"`.
- Inputs are **transparent with a border**, never filled.
- `<option>` gets `bg-[var(--background)]` so it doesn't inherit the system's white background.
- **Search:** icon on the left (`absolute left-3`, `18px`), `pl-[35px]`, and the border reacts to **hover** (`hover:border-[var(--middleground)]`).
- Password: show/hide button positioned on the right inside the field.

### 7.3 Cards

| Card | Recipe |
| --- | --- |
| **KPI (`StatCard`)** | `bg-[var(--foreground)] p-4 rounded-[15px]`; title `text-sm` in `--sub-text`, value `text-2xl font-semibold` (in `--text-head` when `highlight`), description `text-sm` in `--sub-text` |
| **Outlined panel** | `p-4 border-2 border-[var(--foreground)] rounded-[15px]` with an `18px font-medium` title (e.g. "Formas de pagamento") |
| **Feature (marketing)** | `p-6 bg-[var(--second-background)] border-2 border-[var(--foreground)] hover:border-[var(--middleground)] rounded-[24px]`; icon in a circle, `22px` title, description in `--sub-text` |

### 7.4 Navigation

**Dashboard sidebar** (`_components/Sidebar.tsx`, `SidebarUi/Nav.tsx`)
- Item: `flex items-center gap-[12px] px-[15px] py-[8px] rounded-[15px]`, 24px icon + `18px font-medium` text.
- Active: `bg-[var(--middleground)]`. Hover: `bg-[var(--foreground)]`.
- Sub-items (e.g. Cadastro → Produtos, Clientes, Fornecedores, Colaboradores) are indented `ml-[30px]`; inactive ones in `--sub-text`, active ones with `bg-[var(--foreground)]`. The group opens by itself when the current route is inside it.

**Dashboard header:** logo on the left; on the right, the Help, Home and Sign out icons (25px, `hover:brightness-75`).

**Landing header:** logo + text links + vertical divider + "Login" + "Cadastre-se" button. Below `1152px` it becomes a hamburger button that opens a drawer from the right.

**Segmented filters** (e.g. the period in Sales): buttons `px-[15px] py-[5px] border-2 rounded-[15px]`; selected `bg-[var(--middleground)] border-[var(--middleground)]`, the rest `border-[var(--foreground)] hover:border-[var(--middleground)]`.

### 7.5 Tables

- `w-full` inside a `relative w-full overflow-x-auto` wrapper.
- `p-2` cells; rows separated by `border-t-2 border-[var(--foreground)]`; header not bold.
- Numbers and monetary values right-aligned with `whitespace-nowrap`; indexes and codes in `--sub-text`.
- **Empty state:** a single row with the full `colSpan`, centered, `py-8`, text in `--sub-text` explaining the next step ("Nenhum item no pedido. Busque um produto pelo código ou nome para começar.").
- **Pagination** (`RegisterUi/PaginationBar.tsx`): summary on the left; "Página X de Y" (with `aria-live="polite"`) + "Anterior"/"Próxima" buttons on the right.

### 7.6 Modals

```
overlay: fixed modal-overlay flex items-center justify-center transition-fast
panel:   bg-[var(--background)] p-6 rounded-2xl space-y-3 w-full max-w-md transition-fast
```

- Clicking the overlay closes it; the panel uses `stopPropagation`.
- Title `text-2xl font-semibold`, stacked fields, actions on the right.
- If saving fails, the modal stays open so the user can try again.

### 7.7 Other patterns

- **Social proof badge** (`Affirmation`): pill `border-2 border-[var(--middleground)] rounded-full py-2 px-3`, overlapping avatars + `15px` text.
- **FAQ** (native `<details>`): `border-b-2 border-[var(--foreground)] py-5`, question `18px`, answer in `--sub-text`.
- **Stats strip:** grid with `border-y-2 border-[var(--foreground)]`, number in `--text-head` and caption in `--sub-text`.
- **Final CTA** (`.lp-cta`): block with a `--second-background` → `--third-background` gradient, `border-2` in `--foreground` and `24px` radius.
- **Toasts:** `react-hot-toast` (`<Toaster />` in the auth and dashboard layouts), with short messages in Portuguese: `toast.success("Senha alterada! ...")`, `toast.error("Produto não encontrado")`.
- **Inline action links** (e.g. "Criar Conta", "Trocar Senha"): `text-[var(--text-head)]`.
- **Scrollbar:** 15px on web (12px on desktop), track `--background`, thumb `--middleground` (hover `--foreground`).

## 8. Layouts

| Context | Structure |
| --- | --- |
| **Landing and institutional pages** (`/`, `/why`, `/redefine`, `/careers`...) | Header → stacked sections with `sectionPadding` → Footer. Two-column hero (text + desktop/mobile mockups) that becomes a single column ≤1440px |
| **Authentication** (`/login`, `/register`, `/forgot-password`, `/reset-password`) | Header + centered `main` (form with `min-w-[500px]`, `gap-6`) + Footer |
| **Dashboard** (`/dashboard/*`) | `flex-row w-screen h-screen`: fixed 350px sidebar + a column with the header and content (`p-[18px]`) |
| **Desktop POS** | Header with the company name (in `--text-head`) and the operator; body in a `1fr / 400px` grid with the product list on the left and "Venda atual" (current sale, a `bg-second-background` panel) on the right, total in lilac `text-2xl` |
| **Global states** | `loading.tsx` (centered spinner), `not-found.tsx` ("Erro 404", `50px`), `error.tsx` |

### Breakpoints

The project mixes Tailwind breakpoints (`sm`, `md`, `lg`, `xl`, `2xl`) with **arbitrary max-widths**, which are the dominant pattern on the marketing pages:

`max-[480px]` · `max-[512px]` · `max-[640px]` · `max-[768px]` · `max-[1024px]` · `max-[1152px]` · `max-[1280px]` · `max-[1440px]`

Think *desktop-first* on the marketing pages (the base layout is desktop and the `max-[...]` reduce it) and *mobile-first* on the dashboard screens (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`).

## 9. Accessibility

What is already practiced and should be kept:

- `aria-label` on icon-only buttons ("Diminuir quantidade de X", "Abrir menu").
- `title` on the header icons ("Ajuda", "Sair").
- `role="alert"` on error messages and `aria-live="polite"` on counters that change.
- `sr-only` for column headers without visible text.
- `aria-expanded` / `aria-haspopup` on menus.

Watch out:

- `--sub-text` (`#AAA`) passes AA contrast for normal text on `--background` (~8:1) and `--foreground` (~5.3:1), but falls below 4.5:1 on `--middleground` (~4.3:1). Avoid small `--sub-text` text inside active/hover items on `--middleground` (that's why disabled buttons on that background sit at the limit).
- Several inputs use `outline-none`; always replace it with a visible change (`focus:border-[var(--middleground)]`), as in `fieldClass`.
- Prefer `<button>` over clickable `<div>`/`<a>`.

## 10. Known divergences

Things the current code does inconsistently and that are worth aligning when the screen is touched:

1. **Desktop vs. web:** the cash register screens (login, checkout and the cash register bar and dialogs) now follow the web standard (`border-2`, `rounded-[15px]`). The desktop still has no `.transition-fast`/`.transition-normal` utilities and uses Tailwind's `duration-150`/`duration-300` instead.
2. **Mobile (Expo)** doesn't apply the palette or the Geologica font yet.

by caiothedev<br />
#design #layouts #guide