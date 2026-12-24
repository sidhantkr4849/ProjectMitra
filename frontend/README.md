# Frontend

React, Vite and TypeScript client with the ProjectMitra Stitch palette and layouts. Run `npm run dev:web` from the repository root. The client uses the API at `/api/v1` through Vite's development proxy.

The field module caches assigned project metadata in IndexedDB and retains reports and captured image blobs until the server acknowledges their idempotent synchronization request. The service worker caches the application shell and static assets; API responses are intentionally not cached by the service worker.
