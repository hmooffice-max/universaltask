# Universal Task Dashboard V2.0 — Fresh Code Package

This package is a refreshed full project based on the supplied Universal Task V1.3 source. It retains the existing application structure and D1 schema so the configured Cloudflare Worker and database can be kept. It is **not yet a complete reimplementation of every planned V2.0 workflow**; attendance approvals, duty schedules, departments and other advanced workflows still require implementation and acceptance testing.

## Preserved infrastructure
- Worker name: `universaltask`
- D1 database: `universaltask-db`
- D1 database ID: `2ad8b28a-8cbf-45ca-b75b-6d997c1c180c`
- Main branch: `main`
- Existing schema migration `0001_initial.sql` is retained unchanged.

## Authentication update
The login screen accepts a UID or email in the same field. The Worker checks either `users.uid` or `users.email` and verifies the existing password hash. Existing user IDs, UIDs, email addresses, password hashes and sessions are not rewritten by this code change.

## Important database safety
- Do not delete or recreate the D1 database.
- Do not run `wrangler d1 delete` or reset commands.
- This package intentionally includes no new SQL migration.
- Before deployment, confirm that the database ID in `wrangler.toml` is the live production database ID.

## GitHub automatic deployment
A GitHub Actions workflow is included at `.github/workflows/deploy.yml`. In the GitHub repository, add these Actions repository secrets:
- `CLOUDFLARE_API_TOKEN` — token with permission to deploy Workers and access the required account resources.
- `CLOUDFLARE_ACCOUNT_ID` — your Cloudflare account ID.

Push to `main` to run `npm ci` and `npm run deploy`. The workflow deploys the Worker configured in `wrangler.toml`.

## Local development
- `npm ci`
- `npm run dev`
- `npm run typecheck`
- `npm run build`

## Deployment caution
The source package has not been successfully build-verified in this preparation environment. Run the GitHub Actions workflow and review its logs before treating the deployment as production-ready. Keep the existing production Worker active until the new deployment succeeds and login is verified.


## User setup updates
- User creation form now places Role above UID.
- Each user can be assigned multiple departments.
- Each user has configurable Duty In and Duty Out times (default 11:00–19:00).
- Departments can be created from Feature Customisation.
- New additive D1 migration: `0003_workspace_departments_duty.sql`.
- GitHub Actions applies pending D1 migrations before deploying. It does not reset or delete the database.
