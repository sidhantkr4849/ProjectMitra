# Advanced monitoring implementation status

**Updated:** 24 December 2026. This supplement records the latest camera, AI report and map work and supersedes older status notes where they conflict.

## Implemented

- Development demo login accepts non-empty email/password only while the backend development demo endpoint is enabled. The server maps role selection to Administrator, Employee, Contractor or Citizen demo identities. Production does not mount this endpoint.
- Project management now filters and sorts records, shows portfolio totals, and includes 12 explicitly fictional Indian infrastructure demonstration projects.
- Project details show stored project, team, financial, milestone, progress, evidence, camera and AI assessment data. Missing camera/configuration data is labelled as unavailable.
- App evidence flows capture a frame from `getUserMedia()` and do not include a gallery or file picker. The live capture workflow requires a device GPS result and records local capture time/time zone, coordinates, accuracy and capture reference. The backend calculates SHA-256, stores the uploader/server timestamp and writes an audit event. This evidence is self-attested and remains unverified until review.
- Gemini Vision and structured report generation adapters validate JSON responses, apply a 20-second timeout by default, keep API credentials server-side and reject invented evidence identifiers. Camera observations distinguish observed/inferred facts, list uncertainty, and do not derive completion percentages from one frame.
- Government report records persist source snapshots, reporting periods, evidence references, workflow history and statuses. Employees can request review; government administrators/officers can approve or reject. Authorized staff can manually record external submission and acknowledgement references. These actions do not send reports to a government service.
- Infrastructure Map has category/status filters, a fullscreen view and an optional Mapbox satellite base layer. Without `VITE_MAPBOX_ACCESS_TOKEN`, it labels the OpenStreetMap road layer as the available fallback.

## Partially implemented / external setup required

- Gemini camera/report analysis needs a reachable Gemini API and a valid backend `GEMINI_API_KEY`. The browser E2E run received the explicit provider-unreachable response; no generated report was saved. The provider success/review path therefore remains unverified in this environment.
- Satellite imagery needs a licensed Mapbox token in `frontend/.env` as `VITE_MAPBOX_ACCESS_TOKEN`.
- Real-time monitoring needs camera device records and an authorized gateway/stream integration. No IP/RTSP/WebRTC source is registered, so the app shows offline/unconfigured state and does not simulate a live stream.
- Official submission needs a government API or authorized channel. Current manual reference entry is an auditable record of an external action; ProjectMitra does not claim to have transmitted it.
- GPS and browser camera metadata are not independent proof that a photograph is original or that device coordinates are genuine.

## Verification

- `npm run typecheck`: passed.
- `npm test`: passed, 36 backend and 6 frontend tests.
- `npm run build`: passed with the final application code. Vite reports a large main JavaScript chunk (~838 kB minified) as a performance warning.
- Browser E2E used installed Chrome because Playwright's bundled Chromium was not installed. Demo login/navigation tests passed. Workflow cases passed across the full run and targeted retests after correcting the project-create and map test selectors. Report generation's provider-unreachable state passed; the provider-success path could not be exercised.
- Browser capture tests used Playwright's fake media/GPS devices. A physical webcam/mobile camera was not tested.

## Run locally

```powershell
npm install
npm run seed
$env:DEV_AUTO_LOGIN='true'
npm run dev
```

Open `http://localhost:5173/`. The API health check is `http://localhost:4000/api/v1/health`.
