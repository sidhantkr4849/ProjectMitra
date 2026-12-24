# ProjectMitra feature inventory

This inventory was checked against the React routes, navigation catalog, Express endpoints, role guards, database-backed workflows and the supplied Stitch reference exports. A label is marked **Implemented** only where its route has a usable workflow; absent hardware/model integrations are marked **Coming soon**.

## Existing application

- **Frontend:** React, TypeScript, Vite, React Router, TanStack Query, Framer Motion, Lucide and Leaflet.
- **Backend:** Express, TypeScript, Mongoose and MongoDB. Session cookies are HTTP-only. API role checks and project scoping remain authoritative.
- **Roles:** Government Administrator, Government Officer, Government Employee, Public Citizen, Contractor and Field Engineer. Development auto-login is only available in development for Administrator, Employee and Citizen.
- **Existing workflows:** government project CRUD, milestones and review, contractor progress, engineer GPS and offline field reports, evidence upload/review, maps, progress reports, budgets, advisory delay assessments, notifications, audit history and public project/ledger/QR views.
- **Design assets:** supplied Stitch exports remain in `design/stitch-reference/`. The cream, forest green and gold identity and landing hero are retained.

## Feature status

| Category | Feature | Status | Route and access |
| --- | --- | --- | --- |
| Home | Home | Implemented | `/` — public landing page, available from the global drawer |
| Home | Command Center | Implemented | `/government/dashboard` — admin, officer and employee; database-backed portfolio and risks |
| Home | Dashboard Overview | Implemented | `/government/overview` — government read roles |
| Project Management | All Projects | Implemented | `/government/projects` — admin/officer project search, filters, details and management |
| Project Management | Create New Project | Partially implemented | `/government/projects/new` — validated project creation and team assignment; milestones can be added from project details after saving; camera configuration is unavailable |
| Project Management | Project Details | Implemented | `/government/project-details` — selected project details, evidence and milestones |
| Project Management | Project Timeline | Implemented | `/government/timeline` — project milestones, updates and inspections |
| Project Management | Project Milestones | Implemented | `/government/milestones`; contractor and engineer routes preserve their submit/verify steps |
| Project Management | Project Updates | Implemented | `/government/project-updates`; contractor and field-engineer entries use their existing workflows |
| Project Management | Assigned Projects | Implemented | `/government/employee/projects`, `/contractor/projects`, `/engineer/sites` — role-scoped |
| Construction Monitoring | Live Monitoring | Coming soon | `/government/live-monitoring` — explains that no site camera feeds are connected |
| Construction Monitoring | Site Cameras | Coming soon | `/government/cameras` — no camera device registry or stream exists |
| Construction Monitoring | Camera Management | Coming soon | `/government/camera-management` — no provider/device configuration is available |
| Construction Monitoring | Construction Evidence | Implemented | `/evidence` — authenticated, project-scoped photo records, filters and review metadata |
| Construction Monitoring | Photo Capture | Implemented | `/government/photo-capture` for employees: photo upload with optional GPS; `/engineer/photo-capture` for field engineers: GPS-tagged field report |
| Construction Monitoring | Infrastructure Map | Implemented | `/government/map` and `/citizen/map` — authorized/public project map views |
| AI Intelligence | AI Assistant | Partially implemented | `/government/ai-assistant` — supported questions answer from authorized projects, saved risk records and evidence; no generative model is connected |
| AI Intelligence | Camera Analysis | Coming soon | `/government/camera-analysis` — no automated image analysis is connected |
| AI Intelligence | Progress Comparison | Implemented | `/government/progress-comparison` — compares verified photos from the same project location |
| AI Intelligence | Delay Detection | Implemented | `/government/ai-insights` — advisory scoring from stored project history; insufficient history is identified |
| AI Intelligence | Activity Monitoring | Coming soon | `/government/activity-monitoring` — no automated activity detector is connected |
| AI Intelligence | AI Reports | Implemented | `/government/ai-reports` — saved advisory assessments and their evidence |
| Public Transparency | Public Projects | Implemented | `/citizen` — only explicitly public projects |
| Public Transparency | Public Ledger | Implemented | `/citizen/ledger` — published budget, progress and deadline information |
| Public Transparency | Public Progress Tracking | Implemented | `/citizen/progress` — public project completion data |
| Public Transparency | Project Locations | Implemented | `/citizen/map` — public project locations |
| Public Transparency | Public Evidence Gallery | Implemented | `/citizen/evidence` — only verified photos approved for public release |
| Reports & Analytics | Progress Reports | Implemented | `/government/progress-reports` — stored report search and GPS review filters |
| Reports & Analytics | Project Analytics | Implemented | `/government/analytics` — database-backed project status and category summaries |
| Reports & Analytics | Budget Analytics | Implemented | `/government/funds` — prototype ledger; only admin/officer can record entries |
| Reports & Analytics | Construction Reports | Implemented | `/government/reports` — print-ready report from stored project records |
| Reports & Analytics | Notifications | Implemented | `/notifications` — signed-in, role-scoped notifications |
| Reports & Analytics | Activity History | Implemented | `/government/audit-logs` — protected admin/officer audit history |
| Account | Profile | Implemented | `/account/profile` — authenticated session profile |
| Account | Settings | Implemented | `/account/settings` — local accessibility and motion preference |
| Account | Help & Support | Implemented | `/help` — in-app navigation, role and prototype guidance |

## Navigation and permission behavior

- The slide-out drawer is mounted across the landing page, public portal and authenticated screens. Search covers the current role's features, names each category, supports arrow-key selection and has an empty state.
- Categories expand/collapse; selecting a feature closes the drawer. Escape, the close button and backdrop also close it. Browser back/forward and direct feature URLs are supported.
- Government Employees can read their permitted government portfolio and upload evidence. Their uploads remain unverified and private; project, milestone and fund edits remain limited to Government Administrators and Officers.
- Citizens only receive public navigation. Protected government pages redirect them and the backend independently returns `403` for private collection access. The public evidence API only returns verified, approved photos from public projects and omits uploader/private GPS details.
- Contractor and Field Engineer navigation remains available for existing assigned-project, reporting and milestone workflows.

## Remaining feature work

- Connect a real camera provider and provision camera records/credentials before enabling live streams or camera management.
- Add a tested image-analysis/activity-detection model before enabling camera analysis or activity monitoring.
- Add a generative conversational model if free-form AI assistance is required. The current assistant is explicitly labeled as a limited, data-grounded rules-based prototype.
- Project creation saves the project and assigned team. Milestones are added from its project details after saving; inline milestone setup is not part of the creation form.
- Project creation has no camera configuration fields because camera integrations are not available.

## Verification recorded

- `npm run typecheck` — passed for backend and frontend.
- `npm run build` — passed; Vite reports the existing client bundle exceeds its 500 kB advisory threshold.
- `npm test` — passed: 29 backend tests and 6 frontend tests.
- Playwright standard workflow run — all 15 workflow cases reported passed and 2 gated role tests were skipped. The process stayed open after the final green case and was interrupted before Playwright printed its summary.
- Playwright drawer/role run — both navigation and development-auth cases passed with development auto-login enabled. It covered homepage access, search, keyboard selection, route reload/history, employee photo upload, citizen public evidence and citizen denial of private routes. This run reused the pre-started ProjectMitra server and exited normally.
- Playwright used the installed system Chrome because the bundled Chromium download is not present in this workspace.
