# VYSESYSTEM (MOBILE) - ᴇɴ

The Vysesystem mobile app, built with Expo and Expo Router, to keep track of the store from your phone. Like the desktop app, it does not access the database: it consumes the web app's API.

## Running

At the monorepo root, with the web app running (`npm run dev:web`):

```bash
npm install
npm run dev:mobile
```

Then open it in Expo Go (QR code), on the Android emulator (`a`), on the iOS simulator (`i`) or in the browser (`w`).

### API address

The app reads `EXPO_PUBLIC_API_URL` from the root `.env` (default `http://localhost:3000`). On a physical phone `localhost` is the phone itself, so use your computer's address on the network, e.g. `EXPO_PUBLIC_API_URL=http://192.168.0.10:3000`. On the Android emulator, the computer is `http://10.0.2.2:3000`.

## Sign-in

The app signs in with `POST /api/auth/token`, which returns the same session token as the web cookie, and sends it in the `Authorization: Bearer` header. The token is kept in `expo-secure-store` (on the web, in `localStorage`). Signing out, changing the password or removing the account revokes it, just like the cookie. When the API answers 401, the app goes back to the login screen.

## Screens

| Tab | What it shows | Who sees it |
| --- | --- | --- |
| Painel | Your cash register, today's/week's/month's revenue and the latest sales | Everyone (revenue: owner and manager) |
| Vendas | Revenue by period, average ticket, payment methods and rankings | Owner and manager |
| Pedidos | Every sale, with search, status filter and infinite scroll; opens the details, where the NFC-e can be issued | Everyone |
| Fiscal | The monthly closing (gross and net revenue, returns, 12 months) | Owner and manager |
| Ajustes | Profile, switching companies, app version and signing out | Everyone |

The API checks every permission again; the app only hides what the role cannot see.

## Organization

- `src/app/_layout.tsx`: root layout (fonts, TanStack Query, session and the guarded Stack)
- `src/app/login.tsx`, `src/app/(tabs)/` and `src/app/orders/[id].tsx`: screens
- `src/components/ui.tsx`: the components that follow [`DESIGN`](../../DESIGN.en.md) (dark palette, Geologica, 15px corners, 2px borders)
- `src/lib/`: theme, API transport, session token, formatters and permissions
- `babel.config.js` and `metro.config.js`: monorepo adjustments (expo-router lives in the app's `node_modules` and React is pinned to the app's version)
- `assets/images/`: icon and splash

Domain types come from `@vysesystem/types` and the API calls from `@vysesystem/api-client`, the same packages used by the web and desktop apps.

by caiothedev<br />
#mobile