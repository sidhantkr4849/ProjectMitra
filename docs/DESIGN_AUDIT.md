# Stitch design audit

**Audit date:** 22 December 2026  
**Source:** `design/stitch-reference/` (copied unchanged from the supplied Downloads export)

## Source inventory

The export contains nine screen folders. Eight include `code.html`; all nine include `screen.png`. The landing, citizen, contractor and field engineer folders also contain local PNG imagery. The full original export is retained under `design/stitch-reference/` so future implementation work can compare against both source markup and screenshots.

| Screen | Export | Main visual pattern |
| --- | --- | --- |
| Landing page | `projectmitra_landing_page` | White masthead, editorial split hero with infrastructure photography, grid canvas, dark forest sections, public ledger and analytics |
| Government dashboard | `projectmitra_government_dashboard` | 240px forest rail, white title bar, four-cell forest KPI band, GIS telemetry and analytics cards, portfolio table |
| Project management | `projectmitra_project_management` | Shared government shell, search/filter/create toolbar, KPI band, project table and selected project detail |
| Live infrastructure map | `projectmitra_live_infrastructure_map` | Shared government shell, search and status controls, large map panel and selected-project detail rail |
| Contractor dashboard | `projectmitra_contractor_dashboard` | Shared rail, SLA KPI band, project image/summary beside tranche and claim list |
| Field engineer panel | `projectmitra_field_engineer_panel` | Shared rail, telemetry KPI band, inspection cards with field photos and geo-tagged report form |
| AI insights | `projectmitra_ai_insights` | Shared rail, forecast KPI band, portfolio drift chart and priority intervention queue |
| Fund management | `projectmitra_fund_management` | Shared rail, treasury KPI band and milestone-linked tranche ledger |
| Citizen portal | `projectmitra_citizen_portal` | Public masthead, dark open-data hero, search, civic project cards and public observation callout |

## Design tokens observed

- Midnight Forest `#142D29`; Deep Emerald `#244B40`; Warm Ivory `#F5F3ED`; White `#FFFFFF`.
- Champagne Gold `#C6A56B`; Charcoal `#202824`; Muted Grey `#77817A`.
- Semantic status colors: Success `#26845B`, Warning `#D69A39`, Danger `#C64D4D`.
- Sora for headings, DM Sans for body, IBM Plex Mono for identifiers and analytical figures.
- 4px/8px spacing rhythm, hairline structural borders, restrained shadows, compact status pills and 8–10px card radii.
- Dashboard layouts use a 240px left rail, ivory workspace, 24px page gutters, 4-column KPI strip and asymmetric analytical panels.
- Motion is subtle, fast and must honor `prefers-reduced-motion`.

## Integration notes

1. Keep exported files unchanged and use them as visual references.
2. Reuse supplied image assets for hero, citizen and contractor imagery where the route allows it.
3. Build shared shell, KPI band, status pill, table, card and form components so the nine screens remain visually consistent.
4. Make responsive changes at the shell level: collapse the rail on narrow screens and stack analytical panels.
5. Use actual API data for displayed counts and records. Demo seed records must be labelled as demonstration data.
6. The export includes designed map graphics. Runtime maps must use stored GeoJSON coordinates and must not use those illustrative coordinates as project data.

## Known scope gaps in the export

The supplied designs cover eight signed-in/public overview screens but do not provide separate layouts for sign-in, notifications, audit logs, report exports, project creation, error states, empty states or offline synchronization. Those screens should reuse the same shell and component language rather than introducing a second visual system.
