# Deploy Riz Digital Printing on Vercel
For existing D1 databases run docs/d1-agreement-update.sql once before deploying the rental agreement update. Fresh installations use the updated docs/d1-schema.sql.
For sintra photo uploads, follow [the R2 setup steps](docs/SINTRA.md).

Use the whole extracted folder. The project root is the directory containing `package.json`, `vercel.json` and the `api` folder. Deploying only the `dist` folder would omit the account and booking server.

## 1. Import the project

1. Extract the ZIP. Keep the hidden ignore files in place.
2. Add the extracted project to a private Git repository you control. In Vercel, choose **Add New → Project** and import that repository. Select the project root described above.
3. Use the **Vite** preset with **Node.js 24.x**. The included configuration builds with `npm run build`, serves `dist`, and maps API and private page requests to `api/handler.js`. The install command can be `npm ci`.
4. If the project already exists in Vercel, use its **Settings → Environment Variables** before deploying the updated source. You can also deploy the extracted directory using the Vercel CLI from an authenticated account.

## 2. Connect your existing Cloudflare D1 database
1. Open the existing D1 database in Cloudflare and run the SQL from `docs/d1-schema.sql` in its Console. If the console only accepts one statement at a time, run each full statement separately. It creates tables prefixed with `riz_`.
2. Create a Cloudflare API token with Account → D1 → Edit permission scoped to the account that owns your database.
3. In the Vercel project, open Settings → Environment Variables. For Production, set `CLOUDFLARE_ACCOUNT_ID`, `D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN` and `ADMIN_PIN`. Save tokens and PINs only in the server settings.
4. Deploy this updated source to Production. Test signup, sign-in, booking and admin review. D1 is selected when any D1 setting is present. Existing PostgreSQL data requires a separate migration if switching an active site.

### PostgreSQL option

| Server variable | Required value |
| --- | --- |
| `DATABASE_URL` | A PostgreSQL connection string. A linked database providing `POSTGRES_URL` also works. Use only one. |
| `ADMIN_PIN` | Your private six-digit PIN. Preserve any leading zeros. |

- You can connect PostgreSQL through Vercel Marketplace, for example with Neon. Select the pooled connection string with TLS enabled and use a database role that can create the `riz` schema and its tables. The application creates them on first use.
- Keep both variables private in Vercel. Never prefix them with `VITE_`. Use separate database credentials for preview deployments if you enable them. Keep the PIN out of chat, screenshots, code and Git.
- Without a database the public pages can still load, but account and booking requests return a configuration error. Without a valid PIN the admin dashboard stays locked. Neither secret is bundled in this ZIP.
- Deploy or redeploy after setting the variables. Use the HTTPS address Vercel provides. To open the PIN screen, type `/admin` after your site domain in the browser address bar. There is no dashboard link in the site navigation, account menu or footer.

## 3. Check the deployed site

1. In an isolated preview, register a client and request a booking. Confirm it appears as Pending with a reference.
2. Open `/admin` in another browser session. Unlock it privately. Check the dashboard totals, new booking alert and upcoming date.
3. Save a status change, a whole-peso location fee and a client note. The open client page checks for changes about every three seconds, then updates without a page reload.
4. Verify the total and download the receipt. Select **Lock** before leaving the admin dashboard.

Vercel data lives in PostgreSQL. A local SQLite database is separate and is never copied into the deployment. Back up the PostgreSQL database through your provider. No customers, bookings, PINs or private credentials are included.

## Local use and tests

See [README.md](README.md) for local SQLite setup. See [CHECKS.md](CHECKS.md) for verification results. The automated tests use disposable databases and random test PINs.
