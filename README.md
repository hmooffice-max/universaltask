# Universal Dashboard — Navy + Gold (GitHub Candidate V1.0)

A standalone Cloudflare Worker + D1 application. It uses static HTML/CSS/JavaScript assets and does not include a legacy React/Vite source tree or `node_modules` directory.

## Project contents
- `worker/index.js` — API, authentication and role checks
- `public/` — responsive Navy + Gold UI
- `migrations/0001_initial.sql` — additive D1 schema
- `wrangler.toml` — Worker, assets and D1 binding
- `.github/workflows/deploy.yml` — validation and Worker deployment on push to `main`
- `.github/workflows/apply-d1-migrations.yml` — manually triggered D1 migration workflow

## Cloudflare D1 target
- Database name: `universaltask-db`
- Database ID: `0fbb0d97-cede-4481-b1ad-7a4bcea22d44`

**Do not reset, delete, or recreate this database.** Before applying the migration, inspect the existing database schema in Cloudflare D1. The migration uses `CREATE TABLE/INDEX IF NOT EXISTS`, but if existing tables with the same names have a different schema, the application is not compatible until a reviewed migration is prepared. Do not run the migration blindly against a database containing unrelated or incompatible `users`, `attendance`, `tasks`, `sessions`, or `audit_log` tables.

## GitHub setup
1. Create a new empty GitHub repository.
2. Extract this ZIP and upload the *contents* of `UniversalTask_NavyGold_Fresh_V1.0` to the repository root (not the outer folder and not the ZIP itself).
3. In GitHub repository Settings → Secrets and variables → Actions, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Confirm `wrangler.toml` points to the intended D1 database.
5. Inspect the current D1 schema and back it up. Only if the schema is compatible, use Actions → Apply D1 migrations (manual) once.
6. Push to `main`; the deploy workflow runs JavaScript syntax checks and deploys the Worker.
7. Open the Worker URL. On first setup, create the Master Admin password (minimum 12 characters). Initial Admin ID: `masteradmin`.

The migration workflow is intentionally manual so a GitHub push cannot silently alter the existing production database.

## Local checks
Requires Node.js 22+ and npm:
- `npm install`
- `npm run typecheck`
- `npm run dev`

## Implemented foundation
- First-run Master Admin setup and sign-in/sign-out
- PBKDF2-SHA256 password hashing and hashed session tokens
- User creation/editing, role selection and duty-time fields
- Manual attendance submission with In/Out times
- Break duration validation; a reason is required above 90 minutes
- Attendance rejection and resubmission
- Task assignment, employee submission, approval, rejection and resubmission
- Audit log
- Department equality scoping for manager user/attendance/task lists and review/assignment actions
- Responsive animated Navy + Gold interface

## Known gaps — not yet production certified
This candidate is suitable for repository upload and continued testing, **not yet a production-ready sign-off**. The following requirements still need implementation and acceptance tests:
- Attendance is submitted with In and Out together; the requested separate In-first, Out-later punch flow is not implemented.
- One department string per user is supported; multi-department assignment is not implemented.
- Granular per-user permission toggles in User Management are not implemented; role presets are used.
- RHM/HOD hierarchy-specific scopes and approval routing need organisation-specific rules and end-to-end validation.
- Login rate limiting, password reset/recovery, notification delivery, leave/weekoff/holiday handling, reports/export and full audit review UX are not included.
- No live Cloudflare D1 deployment test or browser end-to-end test has been run from this build environment.

## Security notes
- Passwords are stored as salted PBKDF2-SHA256 hashes (210,000 iterations).
- Session tokens are stored as SHA-256 hashes; cookies are HttpOnly and SameSite=Lax, Secure on HTTPS.
- Use HTTPS only in production. Configure backups, rate limiting, Cloudflare protections and account recovery before public onboarding.
- Never commit passwords, API tokens or secrets to GitHub.
