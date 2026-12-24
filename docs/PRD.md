# ProjectMitra product requirements

## Purpose

Unify government officers, contractors, field engineers and citizens around an auditable infrastructure project record. The initial academic MVP prioritizes real project persistence, role-aware access, progress and inspection submissions, milestone review, fund tracking, geospatial visibility, public-safe project views and offline field capture.

## Personas

- **Government officer/admin:** manage the portfolio, assignments and deadlines; review reports and milestones; inspect risk, finances and audit history.
- **Contractor:** view assigned work, submit progress and evidence, and track milestone review and prototype payments.
- **Field engineer:** inspect assigned sites, capture device location and evidence, and retain reports while offline.
- **Citizen:** search only publicly visible projects and view public progress, location, budget and approved evidence without mandatory sign-in.

## Core workflows

1. Officer creates a project with registered GeoJSON coordinates, budget, dates, contractor, engineers and milestones.
2. Contractor submits a dated progress record with evidence; historical submissions remain immutable.
3. Assigned engineer records an inspection, location accuracy and verification result.
4. Contractor submits a milestone; an assigned engineer records verification or requests more review; an officer can approve only verified work or reject it. Each action is audited.
5. An authorized officer records a simulated disbursement against an approved milestone.
6. A field engineer can save a uniquely identified report offline, then retry synchronization without duplicates.
7. Public visitors query and filter public projects without receiving private user or internal finance data.
8. AI insight is stored only when derived from available project history; insufficient evidence is explicit.

## Functional scope

- Landing and role dashboards based on the nine supplied Stitch exports.
- JWT-backed authentication and backend role/assignment authorization.
- Project CRUD, assignment, status, milestones and project detail history.
- Progress reports, inspections, GPS distance checks, media upload metadata and sync records.
- MongoDB geospatial project query and map view.
- AI risk history with deterministic, evidence-based fallback; optional server-side Gemini adapter.
- Milestone review, prototype fund ledger, notifications, audit events and CSV reports.
- Public explorer with field-level privacy.
- PWA shell and IndexedDB-backed field queue.

## Non-functional requirements

- Validate request bodies and parameters at the API boundary.
- Use password hashing, HTTP-only session cookies, rate limiting, security headers and upload limits.
- Enforce access in the backend for every protected resource.
- Support desktop dashboard use and mobile-first field reporting.
- Show loading, empty, validation, offline and failed-sync states.
- Identify seed content as demonstration data.

## Out of scope for the prototype

Real treasury/payment transfer, official government verification, production identity federation, guaranteed AI forecasts, paid satellite imagery and production object storage. These require external integrations and credentials.
