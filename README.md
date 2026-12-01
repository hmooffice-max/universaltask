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


## V2.2 updates
- User role is shown before UID in the create/edit form.
- Employee duty start/end times are configurable per user (defaults 11:00–19:00).
- Users can be assigned to multiple active departments.
- Feature Customisation includes department create/edit/delete management.
- Custom roles can be renamed and deleted; system roles are protected and in-use roles cannot be deleted.
- Additive D1 migration `0002_departments_duty_roles.sql` preserves existing rows.
