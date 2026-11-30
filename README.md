# Universal Dashboard V1 — Navy & Gold

A responsive React/Vite dashboard starter with a Cloudflare Worker + D1 API foundation.

## Included
- Navy & gold animated workspace UI.
- Eight module navigation areas.
- Master Admin configuration preview for modules and custom fields (currently browser-local preview data).
- User ID + password authentication UI.
- One-time initial Master Admin bootstrap protected by a Cloudflare secret.
- PBKDF2-SHA-256 password hashing (210,000 iterations), random opaque session cookies, server-side session storage, logout invalidation, and login audit events.
- Additive D1 migration for authentication; it does not delete existing users or tables.

## Important deployment sequence

1. Create/choose the Cloudflare D1 database and set its ID in `worker/wrangler.toml` (copy from `wrangler.toml.example`).
2. Apply migrations in order:
   - `npx wrangler d1 migrations apply DB --remote`
3. Set the Worker secret:
   - `npx wrangler secret put BOOTSTRAP_TOKEN`
   - Enter a long, random one-time setup token. Do not put this token in source code or share it in chat.
4. Set Worker variable `ALLOWED_ORIGIN` to `https://universaltask.hmooffice26.workers.dev` (exact origin, no trailing slash) if this Worker URL also serves the frontend. The browser uses credentialed requests. If the frontend and API are on different sites, modern browser third-party-cookie restrictions may block cookies; use a same-site custom domain/reverse proxy for production.
5. Deploy the Worker. The frontend has a default API origin of `https://universaltask.hmooffice26.workers.dev`; override it with the Cloudflare Pages build variable `VITE_API_BASE` if your actual Worker URL is different (no trailing slash).
6. Set the Worker variable `ALLOWED_ORIGIN` to the exact deployed frontend origin (for example `https://your-project.pages.dev`, no trailing slash). This is required for credentialed browser requests.
7. Build and deploy the frontend with `npm install` then `npm run build`.

## First login / initial Master Admin

- Open the deployed frontend. If the D1 `users` table is empty, the one-time Master Admin setup form appears.
- Enter the exact `BOOTSTRAP_TOKEN`, desired User ID (minimum 4 characters), name, email, and a strong password (minimum 12 characters). The bootstrap endpoint stores the User ID, email and display name in their matching database columns.
- The initial account is assigned the `Master Admin` role and is signed in automatically.
- After this one-time setup, the bootstrap endpoint refuses further setup attempts. Keep the token private; rotate/remove it after setup if you do not need it again.

## Login behavior
- Sign in with User ID and password.
- Sessions expire after 12 hours and are stored server-side; logout invalidates the session.
- Passwords are never stored as plain text.
- Login attempts are rate-limited per IP + User ID for a 15-minute window.
- Inactive users cannot sign in.
- Login/logout and bootstrap events are recorded in `audit_logs`.

## API routes
- `GET /api/health`
- `GET /api/auth/status`
- `POST /api/auth/bootstrap`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/modules` (authenticated)

## Current limitations
This version adds the secure sign-in foundation and initial Master Admin bootstrap. The full user creation screen, password reset, role/permission editor, and server-backed module data workflows are subsequent implementation work. The existing dashboard configuration preview still uses browser local storage and is not yet production-synced to D1. Do not treat the current preview as a complete production HR system.
