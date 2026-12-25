# ProjectMitra Production Recovery Report

**Reviewed:** 25 December 2026  
**Code pushed:** `047fe53` (`Enable safe production demo access`)

## Current result

The public Vercel site proxies API requests to Render, and the live health endpoint returned `200` with MongoDB connected. The live public API returned 12 clearly labelled fictional demonstration projects. The production admin account requested for `sidhant@2006gmail.com` exists separately from the demo accounts.

Commit `047fe53` is pushed to `main` and is now live through the public proxy. The first post-push check briefly returned `404` for `/api/v1/auth/config`; the route later appeared. Live health returned `200` with MongoDB connected. The current config endpoint returns `demoLoginEnabled:true` and `productionReadOnlyDemo:false`. That is an environment-mode mismatch: the API is exposing development demo auth, not the production read-only mode. Do not treat deployment as complete until Render is corrected and this endpoint returns `productionReadOnlyDemo:true`.

## Changes made

- Added a six-role demo sign-in: government administrator, government officer, government employee, contractor, field engineer, and citizen.
- Kept local demo auto-login behind `DEV_AUTO_LOGIN=true`. Production demo sign-in is separately gated by `DEMO_LOGIN_ENABLED=true` and is off by default.
- Production demo sessions are read-only and scoped to records marked as demonstration data. New projects created by local demo users are also marked as demonstration records.
- Scoped contractor milestones, government approvals, audit records, project exports, and other project-linked reads so demo sessions do not expose non-demo records.
- Kept demo seeding opt-in for production and idempotent. Production seed output no longer prints the shared development password.
- Isolated Playwright from the developer's configured database and ports. Added a local-only E2E rate-limit allowance so the test suite can sign in as several roles without changing the production throttle.

## Live data check

The production database was checked directly after the approved fictional demo seed:

| Record type | Count |
| --- | ---: |
| Demonstration users | 9 |
| Real administrator account | 1 |
| Demonstration projects | 12 |
| Milestones | 36 |
| Progress reports | 36 |
| Inspections | 12 |
| Prototype ledger entries | 24 |
| Media assets | 0 |

The public statistics endpoint reported 12 projects: 10 active, 2 delayed, and 0 completed. These are fictional seed records, not verified government works. No image evidence is seeded.

## Verification

- `npm.cmd run build` — passed for backend and frontend.
- `npm.cmd test` — backend **55/55 passed**; frontend **10/10 passed**.
- Playwright workflows — all tested assertions passed across the supported modes: the standard run exercised the unauthenticated, project, camera/GPS, reporting, offline sync, milestone/fund, mobile map, Socket.IO, and delay-escalation workflows; the development-auto-login run exercised the role switcher and navigation. Two tests are intentionally skipped when their required auth mode is off. The government project E2E fixture now selects a contractor by ID so it is independent of demo display-name changes.
- `git diff --check` — passed.

On this Windows machine, Playwright printed the per-test results but remained open after its web-server shutdown. I stopped the runner after the assertions completed. The warning does not affect the built application; it means the command did not return a clean process exit in this environment.

The production Vercel URL verified during this work is `https://project-mitra-beige.vercel.app/`. The user-provided `project-mitra-qylauxihu-sidhantkr4849.vercel.app` address redirects to Vercel sign-in and is not the public production alias.

## Render action for safe production mode

The live config currently returns `productionReadOnlyDemo:false`, so development demo sessions are not protected by the production read-only guard. In Render, open the `projectmitra-api` service and go to **Environment**. Set these values:

```text
NODE_ENV=production
DEV_AUTO_LOGIN=false
DEMO_LOGIN_ENABLED=true
```

Save and let Render redeploy. This activates the approved public demo flow while keeping demo accounts read-only. Production startup also checks for a valid `JWT_SECRET`, database URI, exact HTTPS origins, and durable media configuration. Then verify:

```text
https://project-mitra-beige.vercel.app/api/v1/auth/config
```

It should return both `demoLoginEnabled:true` and `productionReadOnlyDemo:true`. The login page will show account sign-in and read-only demo access. Demo sessions can view fictional demo records and cannot change them.

I did not submit these changes. The computer-use skill requires stopping after its one recovery retry, and the node-repl transport closed while opening the existing Render tab. No Render API token is available in this session.

## Platform settings and remaining verification

| Variable | Platform | Required format / value | Status |
| --- | --- | --- | --- |
| `NODE_ENV` | Render | `production` | Live auth config reports development demo behavior; set this explicitly to `production`. |
| `MONGODB_URI` | Render secret | Reachable Atlas URI | Database connection verified through API health. |
| `JWT_SECRET` | Render secret | Unique random value, at least 32 characters | Login and cookie behavior covered by tests; secret value not read or recorded here. |
| `WEB_ORIGIN` | Render | `https://project-mitra-beige.vercel.app` | Production CORS/proxy was previously corrected to this origin. |
| `API_ORIGIN` | Render | `https://projectmitra-api.onrender.com` | Production API origin documented in deployment config. |
| `DEV_AUTO_LOGIN` | Render | `false` or unset | Live config indicates the development auto-login path is active; turn it off. |
| `DEMO_LOGIN_ENABLED` | Render | `true` after switching to production mode | Set this to expose only production read-only demo access. |
| `VITE_API_BASE_URL` | Vercel | Leave unset | Vercel uses the same-origin `/api/v1` proxy. |
| `VITE_SOCKET_URL` | Vercel | Leave unset | Socket.IO uses the Vercel origin and proxy. |
| `STORAGE_PROVIDER` | Render | `s3` recommended | Not verified; Render environment access was unavailable. The database has zero media assets. |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Render | Provider-specific private bucket credentials | Not verified. Required for durable evidence uploads. |
| `GEMINI_API_KEY` | Render secret | Optional | Not verified. Without it, AI reports/analysis use configured errors or deterministic fallback behavior. |
| `VITE_MAPBOX_ACCESS_TOKEN` | Vercel | Optional | Satellite tiles require it; the road map can use OpenStreetMap tiles without it. |

No cloud camera hardware is registered. The working camera flow uses a browser camera, device GPS, and uploaded evidence; a real site-camera feed requires a separate camera/provider integration.

## Deployment gate

The code is deployed and API health is good, but the live Render environment is not in production mode. Correct the three Render variables above before public demo access is considered safe. Durable upload storage and optional Gemini/Mapbox credentials remain unverified because the hosting dashboards were not accessible from this session.
