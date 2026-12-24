# Architecture

## Runtime

- **Frontend:** React, Vite, TypeScript, React Router, TanStack Query, Tailwind CSS, Framer Motion, Lucide, Recharts, Leaflet, IndexedDB and PWA service worker.
- **Backend:** Node.js, Express, TypeScript, Mongoose, Zod, JWT, bcrypt, Socket.IO and local development upload storage. Production object storage still needs an adapter and deployment configuration.
- **Persistence:** MongoDB is the source of truth. Demo data is inserted by an explicit seed command.
- **AI:** server-side provider interface with optional Gemini; deterministic fallback uses stored reports and milestones only.

## Data flow

The client calls `/api/v1`. Protected requests use an HTTP-only session cookie; the API authenticates the user, validates input, checks role and resource assignment, applies the domain operation, and writes audit/notification records where appropriate. Public routes project a safe allowlist from explicitly public projects.

Field reports receive a client-generated ID and are persisted locally first. The sync API uses that ID as an idempotency key and returns the previously accepted result for retries.

## Trust boundaries

- Browser role state is presentation-only; backend middleware is authoritative.
- Client GPS and image metadata are evidence, not proof. Store accuracy, distance, timestamps and verification status separately.
- AI output is advisory and timestamped; no AI action can approve a milestone or create a fund transaction.
- Demo data is fictional and labelled in the application and seed script.
- Prototype disbursement records do not initiate transfers.

## Deployment shape

The frontend is a static Vite build. The API is a Node service with MongoDB and a configurable storage adapter. Local uploads are for development only. Production needs an object-store adapter, TLS, managed secrets, backups, a CORS origin allowlist and operational monitoring.
