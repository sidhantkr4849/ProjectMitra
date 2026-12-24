# Backend

Express + TypeScript API backed by MongoDB. Copy this directory's `.env.example` to `.env`, set a unique `JWT_SECRET`, and set `MONGODB_URI`. The API defaults to port 4000 and local upload storage under `backend/uploads` when started through the workspace scripts.

From the repository root, run `docker compose up -d mongodb`, `npm install`, `npm run seed`, then `npm run dev:api`. Seeded data and accounts are fictional development demonstrations only. Do not run the seed command in production.

The API uses HTTP-only signed session cookies, Zod input validation, role and assignment checks, local development uploads, append-style audit events and optional server-side Gemini risk analysis. Local uploads are not intended for production; production needs an object-store adapter.
