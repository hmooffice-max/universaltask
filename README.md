# Universal Task V1.1.4 — Complete Project

This is the complete source project, not a changed-files-only patch. It combines the React/Vite frontend and Cloudflare Worker API on the same `workers.dev` origin. API requests under `/api/*` are sent to the Worker; all other requests are served from the Vite `dist` folder.

## Included
- Navy + gold animated React dashboard.
- Eight module navigation areas.
- User ID + password login screen.
- One-time Master Admin bootstrap form.
- PBKDF2-SHA-256 password hashing (210,000 iterations).
- HttpOnly secure session cookie and server-side session storage.
- Login rate limiting and audit log events.
- Cloudflare D1 migrations.
- Worker static asset serving, so `/api/*` no longer falls through to the login page.

## IMPORTANT BEFORE DEPLOYMENT

1. The root `wrangler.toml` already contains the supplied existing D1 Database ID: `f851013d-e06c-4b9c-bdce-dcac79dfbdb4`.
2. Keep the existing database name/binding `DB`. Do not create a new database, delete the database or drop tables.
3. Cloudflare build root directory must be `universaltask-main` (the folder containing this `package.json` and `wrangler.toml`).
4. Use build command `npm run build` and deploy command `npx wrangler deploy --config ./wrangler.toml`, or run `npm run deploy` from this folder. Do not configure a second empty D1 binding named `DB` in the dashboard; manage the binding from this `wrangler.toml`.
5. Set the Worker secret using the command below.

## Windows setup (beginner steps)

Install Node.js LTS first. Extract this ZIP. Open the extracted `universaltask-main` folder, click the address bar in File Explorer, type `cmd`, and press Enter.

Run these commands one at a time:

```bat
npm install
npx wrangler login
npx wrangler secret put BOOTSTRAP_TOKEN
```

When asked for `BOOTSTRAP_TOKEN`, enter a long random secret and keep it private. This is the one-time setup key, not the Master Admin password.

Then check that `wrangler.toml` contains your existing D1 database ID and run:

```bat
npm run deploy
```

The migration command applies the existing numbered migrations in order. It is additive; it does not reset or delete the database. If Wrangler reports a migration already applied, do not reset the database.

## First Master Admin setup

Open `https://universaltask.hmooffice26.workers.dev/` after deployment. If the users table is empty, the initial setup form appears. Enter:
- Master Admin Name
- Email Address
- One-time Setup Token (the value saved as `BOOTSTRAP_TOKEN`)
- User ID (at least 4 characters)
- Password (at least 12 characters)

The User ID and password are chosen by you during this setup. No default credentials are embedded in the code. After setup, the bootstrap endpoint refuses another initial account creation.

## API checks

Open these URLs in a browser after deployment:
- `https://universaltask.hmooffice26.workers.dev/api/health` — must return JSON with `ok: true`.
- `https://universaltask.hmooffice26.workers.dev/api/auth/status` — must return JSON with `ok: true` and `needsBootstrap` true/false.

If either URL shows the login HTML instead of JSON, the Worker/API deployment is not active for this hostname. If it returns a JSON 500, check the D1 binding, database ID and migrations in Cloudflare Worker logs.

## Security

Never share the `BOOTSTRAP_TOKEN`, passwords, Cloudflare API tokens, or service credentials in chat or GitHub. Do not commit `.dev.vars`. Do not delete/reset the existing D1 database. Change the `ALLOWED_ORIGIN` value only if your frontend is hosted on a different origin.

## Scope note

This is a working authentication + dashboard foundation. The existing module pages and Master Admin controls are still a UI foundation/preview; full employee creation, server-persisted permissions, attendance/task workflows and reporting are not yet implemented end-to-end. Do not use it as a complete production HR system until those modules are finished and tested.
