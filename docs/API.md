# API reference

Base path: `/api/v1`. JSON responses use `{ "data": ..., "error": null }`; failures use `{ "data": null, "error": { "code": ..., "message": ... } }`.

## Authentication and people

- `POST /auth/login` — validate credentials and set an HTTP-only session cookie.
- `POST /auth/logout` — revoke the session cookie.
- `POST /auth/refresh` — renew an authenticated session.
- `GET /auth/me` — return the authenticated profile without password fields.
- `POST /auth/dev-session` — development only, and only while `NODE_ENV=development` and `DEV_AUTO_LOGIN=true`. Accepts an optional role (`GOVERNMENT_ADMIN`, `GOVERNMENT_EMPLOYEE` or `CITIZEN`), creates or loads that fixed fictional demo account and issues the regular HTTP-only session cookie. This route is not registered outside development.
- `GET /users` — government admin/officer-only contractor and engineer directory for project assignment.

## Projects and public access

- `GET /projects` — authorized portfolio with pagination and filters.
- `POST /projects` — government admin/officer create and assign.
- `GET /projects/:id` — authorized project detail, milestones, progress and inspection history; includes `beforeAfter` when two verified, geotagged photos are within 25 metres and `latestVerifiedPhoto` for the field camera guide.
- `PATCH /projects/:id` — government admin/officer update.
- `DELETE /projects/:id` — archive and create an audit record.
- `GET /government/dashboard` — database-derived portfolio totals for admins, officers and read-only government employees.
- `GET /map/projects` — authorized project locations; optional `latitude`, `longitude` and `radiusMeters` use the MongoDB 2dsphere index for nearby queries.
- `GET /public/projects`, `GET /public/projects/:id`, `GET /public/statistics` — public-safe views of explicitly public records only. Project detail includes an optional same-location `beforeAfter` pair made from publicly approved verified photos.
- `GET /public/projects/:id/qr-board` — no login; returns the project name/code, contractor organization or name, sanctioned budget, deadline, newest verified progress and last publicly approved verified photo/date. Private projects return 404; worker names and internal comments are not returned.

## Delay reasons and escalation

- `GET /delay-reasons` — authenticated project-scoped list for contractors/field engineers; government admins, officers and read-only employees see the portfolio.
- `POST /projects/:id/delay-reasons` — government admin/officer only; validates category, description, responsible person and resolution deadline.
- `PATCH /delay-reasons/:id/status` — government admin/officer only; sets `IN_PROGRESS` or `RESOLVED`.
- The scheduled job escalates overdue `OPEN` or `IN_PROGRESS` reasons to active government admins, records an audit event and sends a notification. `DELAY_ESCALATION_INTERVAL_MS` controls the interval (default 60000 ms; minimum 1000 ms).

## Field, media and contractor operations

- `GET /contractor/projects` — assigned projects (the role-filtered `GET /projects` route).
- `POST /contractor/progress` — append a historical progress report.
- `GET /engineer/assignments` — assigned projects (the role-filtered `GET /projects` route).
- `POST /engineer/inspections` — append an inspection.
- `POST /engineer/verify-location` — calculate distance from registered project coordinates.
- `POST /engineer/sync` — idempotent offline report synchronization. Stored reports use `PENDING`, `SYNCED` or `FAILED`; the client displays Saved locally, Syncing, Synced or Needs attention and offers per-report retry for failed uploads.
- `POST /media/upload` — authenticated JPEG/PNG/WebP upload (10 MB maximum). Government roles can attach a photo to an authorized project; contractors and field engineers must be assigned to the project. New uploads are unverified and private.
- `GET /evidence` — authenticated project-scoped evidence records for government roles, contractors and field engineers; supports `projectId`, `verificationStatus`, `publicOnly=true` and `limit` filters.
- `GET /public/evidence` — public-safe gallery records from explicitly public projects, limited to verified photos approved for publication. It excludes uploader identity and private GPS fields.
- `GET /media/:id/file` — resource-authorized media retrieval.

## Milestones, funds and intelligence

- `GET /milestones`; `GET /government/approvals`.
- `POST /contractor/milestones/:id/submit`.
- `POST /engineer/milestones/:id/verify` — assigned field engineer records verification or requests further review.
- `POST /government/milestones/:id/approve` and `/reject`.
- `GET /funds`; `GET /funds/projects/:id`; `POST /funds/transactions` (prototype ledger only).
- `GET /ai/insights`; `POST /ai/projects/:id/predict` (advisory, stored evidence and timestamp). The first three `supportingEvidence` entries are human-readable risk reasons for the dashboard and insight panel.

## Notifications, audit and exports

- `GET /notifications`; `PATCH /notifications/:id/read`; `PATCH /notifications/read-all`.
- `GET /government/audit-logs` — read-only paginated audit history.
- `GET /reports/projects.csv` — government-only project export.

List endpoints accept bounded pagination where implemented. Protected routes enforce role and project assignment on the server.

Development auth controls the selector and cookie only. Government employees can upload project evidence but cannot edit projects, milestones or the prototype fund ledger; project writes and approvals remain limited to government admins/officers. Citizens can use public routes; protected collection reads return `403` and inaccessible project-specific records remain hidden with `404`.

The government Reports screen generates a print-ready report from stored project records; use the browser's print dialog to save it as PDF.

The public QR board at `/qr-board/:id` uses the route above to load its public-safe data and prints through the browser's print dialog. The board QR points back to that public board URL. Milestone review actions remain `POST /government/milestones/:id/approve` and `/reject`; rejection remarks are mandatory and appear in the worker's resubmission view.

## Migrations

- `20261223_create_delay_reasons` — creates the `delayreasons` collection and indexes for deadline escalation and project/status queries.
- `npm run migrate` applies pending migrations. The API also applies them during startup. No database schema migration was needed for photo comparisons, QR boards, risk explanations or sync UI because those use existing project/media/progress fields.
