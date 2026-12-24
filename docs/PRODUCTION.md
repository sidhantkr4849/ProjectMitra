# Production deployment configuration

This guide prepares ProjectMitra for Vercel, Render, and MongoDB Atlas. It does not create cloud resources or deploy the application.

## Vercel frontend

- Repository root: `.`
- Framework: Vite
- Node.js: 24.x
- Install: `npm ci --include=dev`
- Build: `npm run build --workspace frontend`
- Output directory: `frontend/dist`
- Add custom domain `app.example.com`.
- Set Vercel's server-side environment variable `BACKEND_URL=https://api.example.com` with no trailing slash. `vercel.json` uses this value for the external API rewrite.
- Set these production build variables:

```text
VITE_API_BASE_URL=/api/v1
VITE_SOCKET_URL=https://api.example.com
VITE_MAPBOX_ACCESS_TOKEN=<optional public, domain-restricted token>
```

All `VITE_` variables are public in the browser bundle. Do not place credentials there. The API rewrite keeps REST and media on the Vercel origin, while Socket.IO connects directly to Render. Use a shared parent domain and configure `COOKIE_DOMAIN=.example.com` on Render so the session cookie reaches both hosts.

## Render backend

- Service: Node web service connected to the repository's `main` branch
- Root directory: `.`
- Node.js: set `NODE_VERSION=24.24.0`; the root package engine is pinned to the 24.x major tested by this project
- Build: `npm ci --include=dev && npm run build --workspace backend`
- Start: `npm run start --workspace backend`
- Health check: `/api/v1/health`
- Render provides `PORT`; do not set a fixed port.
- Use one instance with the in-process rate limiter. Multiple instances require a shared rate-limit store before scaling.

Required production environment:

```text
NODE_ENV=production
MONGODB_URI=<Atlas production connection string>
JWT_SECRET=<new random secret, at least 32 characters>
WEB_ORIGIN=https://app.example.com
API_ORIGIN=https://api.example.com
DEV_AUTO_LOGIN=false
COOKIE_DOMAIN=.example.com
TRUST_PROXY_HOPS=1
```

Optional app settings:

```text
GEMINI_API_KEY=<backend-only provider key>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_VISION_MODEL=gemini-2.5-flash
GEMINI_REPORT_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=20000
LOCATION_VERIFICATION_RADIUS_METERS=250
BUDGET_PROGRESS_MISMATCH_THRESHOLD_PERCENT=20
DELAY_ESCALATION_INTERVAL_MS=60000
```

### Construction photo storage

The default remains local storage (`STORAGE_PROVIDER=local`, `UPLOAD_DIR=./uploads`). Local files are not persistent across ordinary Render deployments. For production, use a private S3-compatible bucket and set:

```text
STORAGE_PROVIDER=s3
S3_BUCKET=<private evidence bucket>
S3_REGION=<AWS region, or auto for R2>
S3_ENDPOINT=<omit for AWS S3; use the R2 account endpoint for Cloudflare R2>
S3_ACCESS_KEY_ID=<backend credential>
S3_SECRET_ACCESS_KEY=<backend credential>
S3_SESSION_TOKEN=<optional temporary credential>
S3_FORCE_PATH_STYLE=<optional true or false; defaults to true for a custom endpoint>
```

Keep the bucket private, block public access, and issue a bucket-scoped object read/write credential. ProjectMitra does not return object URLs; all downloads pass through the authenticated or explicitly approved public media routes. For R2, use the account's S3 endpoint and `S3_REGION=auto`.

## MongoDB Atlas

1. Create a dedicated production cluster close to the Render region and a database named `projectmitra`.
2. Create an application database user with only `readWrite` access to that database. Keep it separate from Atlas console credentials.
3. Add Render's outbound IP ranges to Atlas Network Access. Do not allow `0.0.0.0/0`.
4. Keep staging and production databases separate and configure backups to match the data retention policy.
5. Store the TLS/SRV connection string only in Render's `MONGODB_URI` setting. Mongoose 9.13.6 uses MongoDB Node driver 7.9, which includes the patched SRV handling.

## Government account provisioning

The demonstration seed is not for production. Provision staff through the interactive backend CLI, which prompts for passwords without echoing them or accepting them as command-line arguments. Run it in a restricted operator environment where `MONGODB_URI` is injected through an approved secret manager or secure environment setup; do not paste the URI into a command or shell history:

```powershell
$env:NODE_ENV = 'production'
npm run user:create --workspace backend
```

The command creates an active non-demonstration government account and accepts only government admin, officer, or employee roles. Provide the initial password through an approved secure channel. Never put the URI or password in source control or deployment logs.

## Offline field data

Pending offline reports remain on the device until the API acknowledges a sync. They are scoped to the account that created them; older unassigned queue records are hidden and do not sync until an engineer explicitly claims them. Logout clears that account's cached project and reference-photo data and asks for confirmation before leaving pending report text, GPS, and photos on the device. Browser IndexedDB is not encrypted at rest; use managed devices and sync before handing a device to another person.
