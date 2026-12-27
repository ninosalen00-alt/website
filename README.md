# Riz Digital Printing

**[Start here for Vercel](VERCEL.md)**

This project includes a React frontend built with Vite and an Express API. The Vercel function uses PostgreSQL and automatically refreshes active booking screens about every three seconds. The local server uses persistent SQLite and server-sent events with a refresh fallback. The server calculates all prices using the catalog in `shared/catalog.js`.

## Local setup

Use Node.js 24.x (24.7 or later) and npm. Run the following from the project folder.

```sh
npm ci
npm run build
npm start
```

The site listens on port 3000 by default. Run `npm run dev` to rebuild and start in one step. Rebuild after changing frontend code, media or catalog entries. Restart the server after changing server code, the catalog or secrets.

## Private settings

| Setting | How to configure it |
| --- | --- |
| `ADMIN_PIN` | Set a **private server secret** containing exactly six digits. Leading zeros are significant. The dashboard stays locked if the secret is missing or malformed. Never put this value in frontend code, a Vite variable, a commit or a message. |
| `DATABASE_URL` | Vercel PostgreSQL connection string. `POSTGRES_URL` is also supported. |
| `DB_PATH` | Defaults to `data/riz.sqlite`. Choose a file on a private persistent volume in production. |
| `PORT` | Defaults to 3000. |
| `NODE_ENV` | Set to `production` on the HTTPS host to require secure cookies. |

For local use, the start command also reads an optional untracked `.env` file. The distributed project contains no live PIN, private keys, accounts, bookings or database.

## Admin dashboard previews

These screenshots show an isolated test booking. The test data is not imported into your project.

- [Desktop view](docs/admin-desktop.png)
- [Phone view](docs/admin-mobile.png)

## Using the site

- Clients sign up with a full name, phone number, username and password. They can pick a service or package before signing in. After authentication, the selected package carries through to the form.
- Clients can request a booking at `/book` and check their requests at `/my-bookings`. Event dates and receipt issue dates use Philippine time. The receipt issue date is the date the request was created.
- At `/admin`, enter the private PIN. The session lasts eight hours. Use **Lock** to end it immediately. New bookings appear automatically. Select a status, enter a whole-peso location fee and a client note, then save. **Copy summary** and **Receipt** use the last saved values.
- **Print** opens the browser print dialog. Use A4 or short bond (US Letter) at normal scale with browser headers and footers off. **Save as PDF** directly downloads a one-page A4 file. The confirmation line on the receipt states that bookings are subject to confirmation by Riz Digital Printing.
- The site uses the newer flyer for packages 5 and 6, and the confirmed original price for package 12. Each price is a starting amount. Extensions are shown for reference. The booking total includes only the chosen package and the owner-entered location fee. Current catalog prices are recalculated when bookings are read, including old bookings. Introduce catalog versions before any future price changes if previous quotes must stay fixed.

## Assets and items to confirm

- **Temporary logo** — `public/logo.jpg` is a close recreation of the artwork visible in chat. Replace it with the original square JPEG to reproduce the exact owner file everywhere, including the header, welcome, favicon and receipts. Rebuild afterward.
- **Video** — `public/booth-loop.mp4` uses the uploaded 13-second portrait clip without its audio track. `public/poster.jpg` is a frame from it. The Watch Video player shows the full frame. The footer can pause or resume the background. Reduced motion displays a still arrangement of glowing colors.
- **Illustrations** — `hero.webp`, `booth.webp` and `printing.webp` are generated illustrations. They do not document the owner's actual equipment or customers.
- **Printing** — the six listed printing items require the owner's confirmation. No printing rates were supplied. Printing-only requests omit the booth package and show “To be confirmed” in the price breakdown. Requests for both services display the booth total and leave printing to be confirmed separately.
- The application uses locally hosted Plus Jakarta Sans and Inter. The PDF fonts and license are in `public/fonts`. No email or review content is used.

## Self-hosting with SQLite

Use HTTPS and a single Node process with a writable, backed-up database volume. Route the entire origin to Express, including `/api`, media and client-side routes. Disable buffering for `/api/events` and `/api/admin/events` and allow long-lived HTTP responses. If a reverse proxy is used, preserve the HTTPS scheme with trusted forwarding headers. Rate limits use the direct peer address, so a proxy may group clients under the same limit. Confirm the proxy and traffic limits before launch. Only serve `dist` and the API. Keep the database and all server settings private.

Passwords are hashed with Argon2id. Session tokens are random and stored as digests. Client sessions expire after seven days. Only the owner PIN unlocks admin access. The backend rejects client-supplied identity fields, status, notes from the administrator, fees and price overrides.

## Verification

```sh
npm ci
npm ci --prefix tests
npm run test:all
```

The separate test dependency installs a disposable PostgreSQL 17 runtime. Use an ordinary non-root account. The browser suite uses Playwright, Chromium and the Poppler `pdftotext` utility. Set `CHROMIUM_PATH` to a compatible browser if needed. The automated tests generate fresh PINs and create isolated databases. No real credentials are required.

Use `npm test` for the seven SQLite API tests, `npm run test:browser` for local browser checks and `npm run test:vercel` for PostgreSQL and function tests. Run `npm run build` before the browser checks. See [the verification results](CHECKS.md).
