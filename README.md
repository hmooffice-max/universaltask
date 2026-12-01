# UniversalTask — Enterprise Dashboard (Cloudflare Workers + D1)

A full-stack **Navy Blue + Golden Premium** Glassmorphism Enterprise Dashboard built for **Cloudflare Workers** and **Cloudflare D1 (`universaltask-db`)**.

## Configured Database Binding
- **Worker Name**: `universaltask`
- **D1 Database Name**: `universaltask-db`
- **D1 Database ID**: `2ad8b28a-8cbf-45ca-b75b-6d997c1c180c`

## Included Modules
1. **Command Center Dashboard**: Animated KPI cards, Chart.js graphs, Executive Calendar & Live Activity Feed.
2. **Attendance Management**: Live biometric clock, Punch In/Out, Break timer, Leave/Weekoff requests, Approval queue & CSV export.
3. **Task Management**: Task creation, assignment, frequency, priority, weightage %, custom fields & multi-level approval.
4. **To-Do List**: Personal daily checklist, progress bar, due dates & timed reminders.
5. **User Management**: Add/Edit/Delete users, custom UIDs, hierarchy levels, granular module permissions & Active/Inactive toggles.
6. **Audit Management**: Immutable Cloudflare Edge audit trail of logins, punches, approvals & Master Admin changes.
7. **Master Admin Studio**: Add/Rename/Delete/Toggle modules, custom form fields & dropdowns, unlimited hierarchy levels, widget visibility toggles & workflow rules.

## Quick Deploy Commands
```bash
npm install
npx wrangler d1 execute universaltask-db --remote --file=./migrations/0001_init.sql
npx wrangler deploy
```
*(Note: The Worker also includes an automatic schema initializer on first API request so it runs with zero database setup errors.)*
