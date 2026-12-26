# VYSESYSTEM (DESKTOP) - ᴇɴ

The VYSESYSTEM desktop app for the cash register, built with Electron, React and Vite ([electron-vite](https://electron-vite.org)). It runs on Windows, macOS and Linux.

The desktop app does not access the database: it is a client of the web app's API (`apps/web`), just like the browser. That is why the web app has to be running, either locally or deployed.

## Running

At the monorepo root, `npm run dev` starts the web and desktop apps together (the desktop waits for the web app to answer on port 3000). To open only the desktop app, with the web app already running (`npm run dev:web`):

```bash
npm run dev:desktop
```

Sign in with the same user as on the web (in the demo database: `caio` / `12345678`).

### Pointing to another server

The app uses `http://localhost:3000` by default. To change it:

- **At build time:** set `MAIN_VITE_API_URL` in the `.env` at the monorepo root (the same one the web app uses; see the root `.env.example`). The value is embedded in the generated app. Only variables with the `MAIN_VITE_` prefix go into the app, so the web app's secrets are not bundled.
- **When opening the app:** set the `VYSE_API_URL` environment variable, which takes priority over the build value.

In production, always use an `https://` URL.

### Kiosk mode

For a computer dedicated to the cash register, open the app with `--kiosk`: it takes up the whole screen, with no borders or title bar.

## Building the installer

```bash
npm run dist:desktop
```

The installer for the current OS is written to `apps/desktop/release`: `.exe` (NSIS) on Windows, `.dmg` on macOS and `.AppImage` on Linux. To build for another OS, use `npm run dist:win`, `dist:mac` or `dist:linux` inside `apps/desktop`. Usually each one has to be built on its own OS (or in CI with runners for each). The configuration lives in `electron-builder.yml`.

### Automatic updates

The installed app checks for new versions in the [GitHub Releases](https://github.com/caiothedev/vysesystem/releases) when it opens and every 4 hours (`src/main/updater.ts`, with `electron-updater`). The update is downloaded in the background and installed when the app is closed, so the cash register never restarts in the middle of a sale. Nothing is checked in development mode; in the installed app, `VYSE_DISABLE_UPDATES=1` turns the check off.

To publish a version:

1. Update `version` in `apps/desktop/package.json` (e.g. `0.2.0`) and commit it.
2. Create and push the tag with the same version:

   ```bash
   git tag desktop-v0.2.0 && git push origin desktop-v0.2.0
   ```

3. The `.github/workflows/release-desktop.yml` workflow builds the Windows, macOS and Linux installers and uploads them to a **draft** release. Review and publish the draft: only then do the installed apps receive the update.

The API URL embedded in the installers comes from the `DESKTOP_API_URL` repository variable (Settings → Secrets and variables → Actions → Variables).

Limitations: on macOS, automatic updates only work with a signed and notarized app (the workflow currently builds it unsigned); on Linux, only in the AppImage format.

### How requests work

The screens use the same functions as the web app, from `@vysesystem/api-client` (`getProducts`, `createSale`...). In `src/renderer/src/main.tsx`, the transport of these functions is replaced by `window.vyse.api.request`, which sends the request over IPC to the main process. There, `src/main/api.ts`:

1. accepts only `/api/...` paths and the known HTTP methods;
2. sends the request to the configured URL, attaching the session cookie;
3. stores the new token when the API sends `Set-Cookie` on login, and deletes it on logout or when the session expires.

This way the token never reaches the page's JavaScript (the same role as the `httpOnly` cookie in the browser). The web API did not need any changes.

### Security

- The window runs with `sandbox`, `contextIsolation` and without `nodeIntegration`: the page has no access to Node or to `ipcRenderer`.
- IPC only answers the app's own page. Navigation to other origins is blocked, and `https://` links open in the default browser.
- The token is saved with `safeStorage` (DPAPI on Windows, Keychain on macOS, libsecret on Linux). Without an available keyring (e.g. Linux without gnome-keyring/kwallet), the session only lasts while the app is open.
- The app opens a single instance per computer.

### Cash register and NFC-e

When signing in with no open cash register, the app offers to open one (with the starting change). The bar at the top shows the open cash register, the sales and the cash expected in the drawer, with the withdrawal, deposit and closing buttons; closing asks for the counted cash and shows the surplus or shortage. These are the same routes as the web app (`/api/cash-registers`), so a cash register opened on the desktop shows up in the dashboard and vice versa.

After each sale, the "Emitir NFC-e" (Issue NFC-e) button issues the sale's invoice; once the invoice is authorized, the printed receipt (F8) includes the number, access key and protocol. Cancelling and checking an invoice that is still processing are done in the web dashboard, under Pedidos (Orders).

### Receipt printing

"Visualizar" (F8) opens the system print dialog. "Térmica" (Thermal) sends the receipt straight to the printer chosen in the list (or to the system default), without a dialog. Both go through the system's printer driver (`src/main/printing.ts`).

### Offline sales

If the server cannot be reached, the cash register keeps selling and sends the sales when the connection comes back (`src/main/offline.ts`):

- While online, the main process keeps a copy of the catalog, the signed-in user and the open cash register. Offline, product search and the cash register bar use that copy.
- Each sale is written to an encrypted queue on disk (`offline-sales.bin`, in the app's data folder) before the screen confirms it, and survives closing the app or a power cut. On Windows, in the first seconds of the very first run the encryption key is not on disk yet, so the queue is written as plain text and encrypted 15 seconds later. Every sale carries an idempotency key, so sending it twice never duplicates it.
- The app retries every 30 seconds, in the order the sales were made, keeping the price charged and the time of the sale. The sale enters the cash register that is open when it is sent.
- A sale the server refuses (e.g. the stock ran out elsewhere in the meantime) stays in the list with the reason, to be sent again or discarded.
- Sales are only sent under the same user and company that made them.
- Not available offline: signing in, store credit (fiado), NFC-e, searching clients and opening or closing the cash register.

### Tests

`npm run test --workspace=vysesystem-desktop` covers the main process (`src/main/*.test.ts`): request validation, session, files, printing and the offline queue. Electron is replaced by a stub, so its binary is not needed.

### Next steps

- Opening the cash drawer and native ESC/POS commands

by caiothedev<br />
#desktop