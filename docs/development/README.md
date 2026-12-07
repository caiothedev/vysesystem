# DEVELOPMENT DOCUMENTATION - ᴇɴ

## Platforms

| App | Folder | Technology | How it talks to the data |
| --- | --- | --- | --- |
| Web | `apps/web` | Next.js | Owns the API (`/api/*`) and the database (Prisma + Postgres) |
| Desktop | `apps/desktop` | Electron + React + Vite | Client of the web API, through Electron's main process |
| Mobile | `apps/mobile` | Expo / React Native | Screens not yet integrated with the API |

## Shared packages

- `@vysesystem/types` (`packages/types`): domain types (product, sale, client...).
- `@vysesystem/schemas` (`packages/schemas`): Zod schemas. The web app validates the route bodies with them, and the forms (web and desktop) can reuse them.
- `@vysesystem/api-client` (`packages/api-client`): one function per API route (`getProducts`, `createSale`...). The request is sent by a swappable *transport* set with `setTransport`: the web app uses same-origin `fetch`, and the desktop app uses the `window.vyse.api.request` bridge.

## Desktop

The desktop app is a cash register: login and a sale screen with search by code or name (compatible with barcode scanners). The architecture, security and how to build the installer are in [`apps/desktop/README.md`](../../apps/desktop/README.md).

by caiothedev<br />
#documentation #code