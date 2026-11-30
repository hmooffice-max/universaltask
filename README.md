# Universal Dashboard V1 — starter preview

A new navy-blue and gold animated workspace prototype with eight requested modules and a Master Admin configuration preview.

## Included in this delivery
- Responsive React + TypeScript + Vite frontend.
- Framer Motion transitions and animated dashboard elements.
- Eight module navigation entries.
- Master Admin preview: enable/disable modules and add/remove custom fields.
- Local browser persistence for preview configuration.
- Cloudflare Worker API starter and D1 migration schema for users, roles, permissions, modules, custom fields, hierarchy, records, audit logs and workflow rules.

## Run locally (Windows)
1. Install Node.js LTS.
2. Extract this ZIP and open the `universal-dashboard-v1` folder in Terminal.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the local URL shown by Vite.
6. Run `npm run build` to verify a production frontend build.

## Cloudflare D1 preparation
1. Create a D1 database named `universal-dashboard`.
2. Copy `worker/wrangler.toml.example` to `worker/wrangler.toml` and replace the database ID.
3. From the `worker` directory, install Wrangler in your environment and apply `migrations/0001_initial.sql` to the remote database.
4. Deploy the Worker only after authentication, authorization, input validation, rate limiting and audit enforcement have been implemented and reviewed.

## Important scope and safety notes
This is V1's UI and backend foundation, not a production-ready attendance or HR system. The displayed KPI values are sample data. The frontend customisation preview is stored in the current browser only; it is not yet synced to D1. Login, Firebase Authentication, employee punch validation, approval workflows, report generation, file storage, server-side permission enforcement, backup/restore and production audit trails are not yet connected. Do not enter real employee or confidential data in this preview.

## Planned implementation sequence
1. Authentication and Master Admin bootstrap with secure server-side roles.
2. Persisted module/field/role/level/hierarchy configuration in D1.
3. Attendance, task, to-do and approval workflows.
4. Reporting builder, export and audit history.
5. Storage integration, monitoring, backup and security testing.
