# ProjectMitra

ProjectMitra is an academic prototype for infrastructure project monitoring, field reporting, milestone review and public transparency. It follows the supplied Google Stitch designs in `design/stitch-reference/`.

> All seeded projects and activity are fictional demonstration data. They are not verified government projects, and the prototype does not transfer real funds.

## Current status

The existing React/Vite and Express/Mongoose application now has a global searchable feature drawer and role-aware routes. See the [feature inventory](docs/FEATURE_INVENTORY.md), [implementation status](docs/IMPLEMENTATION_STATUS.md), [API reference](docs/API.md) and [testing notes](docs/TESTING.md) for coverage and limitations.

## Planned local setup

Prerequisites: Node.js 24+, npm 10+, and MongoDB 7+ (local or Atlas).

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` and a unique `JWT_SECRET`. The example enables development auto-login; it is refused when `NODE_ENV=production`. The frontend defaults to the Vite `/api/v1` proxy; copy `frontend/.env.example` only if you need to override that public API base URL.
2. Run `docker compose up -d mongodb` if using the included local MongoDB service. Install workspace dependencies with `npm install`.
3. Seed clearly labelled demonstration users and project records with `npm run seed`.
4. Start frontend and backend with `npm run dev`. If both services are already healthy, the command reports their URLs and exits cleanly. If one service is already running, it starts only the missing service.

The API applies pending database migrations during startup. Run `npm run migrate` to apply them separately before starting the API.

Development-only password for accounts created by `npm run seed`: `MitraDemo!2026`. Officer: `officer@projectmitra.local`; admin: `admin@projectmitra.local`; contractors: `contractor@projectmitra.local`, `meridian@projectmitra.local`, `trident@projectmitra.local`; engineers: `engineer@projectmitra.local`, `engineer2@projectmitra.local`, `engineer3@projectmitra.local`. The auto-login employee and citizen identities are separate fixed demo accounts and have no password-based login. Do not use demo accounts outside local development.

When `NODE_ENV=development` and `DEV_AUTO_LOGIN=true`, opening the local Vite app automatically creates an HTTP-only development session using `DEV_DEFAULT_ROLE` (default `GOVERNMENT_ADMIN`). The local demo selector supports all six roles. Set `DEV_AUTO_LOGIN=false` to use normal sign-in locally. On production, keep `DEV_AUTO_LOGIN=false`; set `DEMO_LOGIN_ENABLED=true` only when read-only production demos are wanted. The login page then offers real-account sign-in and demo access. Production demo sessions can read only fictional demonstration projects and cannot perform write requests. This flag is off by default.

## Workspace

- `design/stitch-reference/` — unchanged Google Stitch exports supplied for this project.
- `docs/` — product, architecture, database, API, test and phase documentation.
- `frontend/` — React/Vite client.
- `backend/` — Express/MongoDB API.

## Deployment

The backend runs on Render and the frontend on Vercel. The Vercel config builds the frontend workspace and proxies `/api/v1` and `/socket.io` to `https://projectmitra-api.onrender.com`, so browser session cookies stay on the Vercel origin. On Render, set `NODE_ENV=production`, `PORT` to Render's port value, `MONGODB_URI` (Atlas or another reachable MongoDB), a unique `JWT_SECRET`, `WEB_ORIGIN` to `https://project-mitra-beige.vercel.app` (without a trailing slash), and `API_ORIGIN=https://projectmitra-api.onrender.com`. Leave `COOKIE_DOMAIN` unset for the Vercel proxy setup. Keep `DEV_AUTO_LOGIN=false`. Set `DEMO_LOGIN_ENABLED=true` only to expose read-only demo sign-in for the six roles; otherwise leave it false or unset.

| Variable | Platform | Production value / format | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Render | `production` | Enables secure production checks and cookies. |
| `PORT` | Render | Render-provided port | HTTP listener. |
| `MONGODB_URI` | Render | Atlas connection string | Production database. |
| `JWT_SECRET` | Render secret | Random, unique, at least 32 characters | Signs sessions. |
| `WEB_ORIGIN` | Render | `https://project-mitra-beige.vercel.app` | Exact frontend origin allowed by CORS and CSRF checks. |
| `API_ORIGIN` | Render | `https://projectmitra-api.onrender.com` | Public API origin used by production validation. |
| `DEV_AUTO_LOGIN` | Render | `false` or unset | Local automatic demo session; must stay off in production. |
| `DEMO_LOGIN_ENABLED` | Render | `true` to enable read-only demos; otherwise unset/`false` | Exposes six demo roles against fictional projects only. |
| `STORAGE_PROVIDER` | Render | `s3` recommended | Durable uploaded evidence storage. |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Render secret/config | Provider-specific S3-compatible settings | Persistent private object storage. |
| `GEMINI_API_KEY` | Render secret | Optional provider key | Enables live Gemini analysis and report generation. |
| `VITE_API_BASE_URL` | Vercel | Leave unset in production | Production API uses same-origin `/api/v1`. |
| `VITE_SOCKET_URL` | Vercel | Leave unset in production | Production Socket.IO uses the Vercel origin and proxy. |

The current seed contains nine demonstration users, twelve projects, thirty-six milestones, thirty-six progress reports, twelve inspections and twenty-four prototype ledger rows. There are no seeded media assets; uploaded image delivery depends on the Render storage configuration above. Gemini and map integrations depend on their respective credentials/provider availability.

Production media needs durable storage. Configure private S3-compatible storage with `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and (for R2) `S3_ENDPOINT`. Render container filesystems are not a substitute for durable media storage. Run `npm run migrate` once against the production database before first use, then provision a real user with `NODE_ENV=production npm run user:create` using the production database settings.

For Vercel, either the repository root or `frontend` can be the project root. Root `vercel.json` and `frontend/vercel.json` both set the frontend build and Render proxy destinations. Set no production API/socket URL override; production uses the same-origin `/api/v1` and `/socket.io` proxy paths.

## Important behavior

- Backend authorization is authoritative; client-side role checks only shape navigation.
- Development role switching uses fixed fictional demo identities and a server-issued session cookie. It is unavailable in production and never changes backend authorization rules.
- Government employees can upload photos to projects in their authorized portfolio; project, milestone and fund writes remain limited to government admins/officers. New evidence stays unverified and private until reviewed.
- Public APIs expose only explicitly public projects and approved public information.
- AI outputs are advisory. If there is not enough stored project history, the system must say so.
- Field reports created offline remain in a local queue until the server acknowledges an idempotent sync request.
- Engineers can reopen previously cached site assignments offline; an assigned engineer must verify submitted milestones before an officer can approve them.
- Payment entries represent prototype ledger records only.

## Added monitoring workflows

- Milestones move through contractor submission, engineer verification, and officer approval or rejection. Rejection requires a reason, workers see it before resubmitting, and each state change is audited.
- Official dashboards compare sanctioned spend with physical progress. Spend ahead of physical progress is flagged using `BUDGET_PROGRESS_MISMATCH_THRESHOLD_PERCENT` (default 20 percentage points) and included in delay prediction evidence.
- Government users track delay reasons, owners and deadlines. Overdue reasons are escalated to an active government admin by the scheduled backend sweep and generate an audit event and notification.
- Authorized project views and public project pages can compare the earliest and latest verified photos from the same GPS location. Field engineers can align a live camera view with the last verified project photo; the reference is cached locally for offline work.
- Explicitly public projects have a QR board at `/qr-board/:id`. The board shows the contractor, sanctioned budget, deadline, latest verified progress and last publicly approved verified photo. Use **Print / Save PDF** on the board to print it or save it as a PDF.
- AI assessments show up to three plain-language reasons next to the risk category and probability.
- Field reports show Saved locally, Syncing, Synced or Needs attention. Failed queue items can be retried individually.

New API routes and response details are documented in [docs/API.md](docs/API.md). The delay-reason collection and its escalation indexes are created by migration `20261223_create_delay_reasons`; the camera reference cache uses IndexedDB version 2 in the browser.

The latest live-camera, GPS evidence, Gemini report, optional satellite map and external integration status is documented in [docs/ADVANCED_MONITORING_STATUS.md](docs/ADVANCED_MONITORING_STATUS.md). Demo login includes Government Administrator, Government Employee, Contractor and Public Citizen; arbitrary non-empty credentials are accepted only in local development.
