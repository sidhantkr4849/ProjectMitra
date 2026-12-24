# Testing

## Commands

From the repository root:

- `npm test` runs backend and frontend unit suites.
- `npm run typecheck` checks TypeScript in both workspaces.
- `npm run build` builds the API and production frontend.
- With MongoDB running, `npm run seed` creates the fictional demo data. Then `npm run test:e2e` runs the Playwright browser journeys. Playwright uses the existing API and frontend servers when they are already running.

## Verification run — 24 December 2026

- Backend unit tests: **29 passed**. Includes development auth production gating and role definitions alongside milestone approval/rejection/resubmission, mismatch threshold, delay escalation, risk reasons, public QR data and photo selection.
- Frontend unit tests: **6 passed**. Includes QR generation and URL limits, sync labels, and existing format/export helpers.
- `npm run typecheck`: passed for backend and frontend.
- `npm run build`: passed. The minified client bundle is 800.93 kB (235.75 kB gzip), above Vite's 500 kB advisory threshold.
- Full Playwright run with `DEV_AUTO_LOGIN=false`: **15 passed, 2 role-specific cases skipped by design**, exit 0. It covered login errors, admin project creation/details, contractor progress/photo upload, engineer GPS and offline sync, public privacy, role guards, milestone approvals, GIS/mobile, notifications and delay escalation.
- Separate Playwright navigation and development-auth run: **2 passed** with `DEV_AUTO_LOGIN=true`. It verified the drawer/search/history and mobile flows, employee photo upload, citizen public evidence, role switching, and backend denial of private routes/API reads. This run reused a healthy, pre-started ProjectMitra server and exited normally.
- The browser run used the installed system Chrome because the bundled Chromium executable is not present. The local MongoDB demo data is fictional; Atlas connectivity and a live Gemini request were not tested.

To rerun the standard workflow suite from PowerShell, start the app in one terminal and let Playwright reuse the healthy services from a second terminal:

```powershell
# Terminal 1
$env:DEV_AUTO_LOGIN = 'false'
$env:DELAY_ESCALATION_INTERVAL_MS = '1000'
npm.cmd run dev

# Terminal 2
$env:DEV_AUTO_LOGIN = 'false'
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run test:e2e

# For the role journey, stop Terminal 1 and restart the app with auto-login enabled.
# Then run these in Terminal 2. Playwright reuses the healthy server and exits normally.
$env:DEV_AUTO_LOGIN = 'true'
npx.cmd playwright test tests/e2e/navigation.spec.ts tests/e2e/dev-auth.spec.ts
```

## Manual test checklist

Use seeded demo accounts for role checks. To test real photo capture, allow camera and location access in the browser.

1. **Milestone approval:** As a contractor, submit a milestone. As the assigned engineer, verify it. As an officer, reject it with a reason and confirm a blank reason is rejected. Confirm the contractor sees the reason and can resubmit; approve the resubmission and inspect the audit log for the transitions and actor/time.
2. **Budget versus progress:** As an officer, compare sanctioned budget, spend and physical progress on the dashboard. Confirm spend ahead by more than the configured threshold is marked `Mismatch`; change `BUDGET_PROGRESS_MISMATCH_THRESHOLD_PERCENT` and confirm the configured threshold is used. Open AI insights and confirm mismatch is cited when applicable.
3. **Delay reasons:** As an officer/admin, add each supported reason category with a responsible person and deadline, update status, and confirm invalid values are rejected. Set a deadline in the past and wait for the scheduled sweep; confirm escalation and notification to the next-level officer and the audit record.
4. **Before/after photos:** Add verified, geotagged photos for the same location on different dates. Confirm the project view selects the earliest and latest pair, labels both dates, and allows the slider to move. Confirm distant or unverified images are excluded.
5. **Same-angle camera guide:** With a prior verified photo available, open the field camera and confirm the guide appears at 40% opacity over the live preview. Capture a photo. Turn off network access, reopen the cached assignment and confirm the cached reference still appears.
6. **Public QR board:** Mark a project public and open its QR board while signed out. Confirm project name, contractor, sanctioned budget, deadline, latest verified progress and photo/date appear; confirm worker names and internal comments do not. Print or save the board as PDF. Confirm a private project returns unavailable.
7. **Risk reasons:** Open an official dashboard and AI insights. Confirm each risk score has up to three human-readable reasons and that stale updates, overdue milestones and spend ahead of progress are reflected when present.
8. **Offline sync status:** Save a report offline and confirm `Saved locally`; restore connectivity and observe `Syncing` then `Synced`. Force an upload failure, confirm `Needs attention`, use that row's Retry button and confirm successful sync removes it from the pending queue.
9. **Development authentication:** With `DEV_AUTO_LOGIN=true`, open localhost and confirm it enters the configured dashboard without a login form. Switch through admin, employee and citizen; verify the employee can upload evidence but cannot edit projects/milestones/funds, the citizen can load public projects but gets `403` for private APIs, then refresh and confirm the selected role remains. With `NODE_ENV=production`, confirm `POST /api/v1/auth/dev-session` returns `404` even if the flag is true.
10. **Feature navigation:** Open the drawer from the homepage, search for camera/evidence, expand and collapse categories, use Escape and the backdrop, then switch roles. Confirm citizens only get public navigation and a direct government photo-capture URL returns them to the public portal.

## External services

- Atlas DNS/connectivity from this environment remains unverified.
- A live Gemini provider request remains unverified; deterministic fallback behavior and mocked provider success are covered by unit tests.
