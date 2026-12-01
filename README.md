# Universal Task Dashboard — V.1.4

A fresh standalone project. No legacy dashboard source is included.

## Stack
- React + TypeScript + Vite frontend
- Cloudflare Worker API using Hono
- Cloudflare D1 database
- PBKDF2-SHA256 password hashing and HttpOnly session cookies

## Cloudflare D1
The supplied database is configured in `wrangler.toml`:
- Database: `universaltask-db`
- ID: `2ad8b28a-8cbf-45ca-b75b-6d997c1c180c`

Do not create a second database if this one already exists. Confirm the database ID in Cloudflare before deploying.

## Setup (Windows PowerShell)
1. Install Node.js LTS and Git.
2. Extract this ZIP and open the `universaltask` folder in a terminal.
3. Run `npm install --legacy-peer-deps` (matches the Cloudflare type dependency lock in this project).
4. Run `npx wrangler login`.
5. Confirm the D1 database exists and the ID in `wrangler.toml` is correct.
6. Run `npm run db:remote` to apply the initial migration. This creates tables; it does not drop or reset existing data.
7. Run `npm run deploy`.
8. Open the deployed Worker URL. On first visit, create the Master Admin account. Use a unique password of at least 12 characters.

## Local development
- `npm run dev` starts the Vite frontend.
- For API-backed local development, use Wrangler with a local D1 database and configure a Vite `/api` proxy to the local Worker if desired. Production uses a same-origin Worker API.
- `npm run typecheck` checks frontend TypeScript.
- `npm run build` builds the frontend.

## V.1.4 fixes
- Fixed unauthenticated access to `/api/auth/status`; first-run setup detection now works before login.
- Updated `@cloudflare/workers-types` to the Wrangler 4 compatible v5 type package to avoid the peer dependency conflict seen during install.
- Build the frontend before deployment; do not reset or delete the existing D1 database.

## Included in V.1
- First-run Master Admin setup and sign-in/out
- User create/edit/deactivate/delete (UID is immutable after creation)
- Roles creation and baseline role presets
- Attendance, task and to-do record CRUD with statuses and due dates
- Custom fields and dropdown options
- Module enable/disable
- Audit log capture and viewer
- Dashboard statistics, activity feed and responsive premium navy/gold UI

## Important scope notes
This is the V.1 foundation, not a claim that every advanced workflow in the full brief is complete. Leave/holiday/shift policies, full custom report builder/export, granular per-field permission matrix, notification delivery and calendar scheduling remain outside this incremental update and require further implementation and acceptance testing before production use. The current role editor creates roles with a basic default permission set; do not treat it as a complete authorization matrix. Review the API and run end-to-end tests before onboarding real users.

## Security and operations
- Passwords are stored as salted PBKDF2-SHA256 hashes.
- Session cookies are HttpOnly, SameSite=Lax and expire after seven days.
- Always deploy over HTTPS. Configure Cloudflare Access/WAF and backups appropriate to your organisation.
- Add rate limiting and account recovery before public production use.
- Keep `wrangler.toml` database ID aligned with the actual D1 database. Never put credentials or service keys in frontend files.

For local API testing, open two terminals after `npm install`:
- Terminal 1: `npm run dev:api`
- Terminal 2: `npm run dev`
The Vite dev server proxies `/api` requests to Wrangler on port 8787.


## V.1.4 password hashing compatibility fix
- New passwords are hashed with PBKDF2-HMAC-SHA256 at 100,000 iterations, within the Cloudflare Workers Web Crypto runtime limit reported by the deployment logs.
- The stored hash format records the iteration count so verification uses the same count.
- No database schema or migration changes are included in this release. Do not rerun migrations for this update.
