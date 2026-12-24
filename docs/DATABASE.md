# Database model

MongoDB is the persistent source of truth. Mongoose schemas use timestamps, validation and indexes.

| Collection | Purpose and key indexes |
| --- | --- |
| `users` | Role and account identity; unique normalized email. Roles include government admin/officer/employee, field engineer, contractor and citizen. Development demo identities are marked `demonstration`; their password hashes are never returned. |
| `projects` | Project fields, GeoJSON `Point`, contractor and engineer references; `2dsphere` coordinates, unique project code, status/category indexes. |
| `milestones` | Project reference, planned/actual dates, allocation, engineer verification and officer review state; project/status indexes. |
| `progressreports` | Immutable dated contractor/engineer reports, coordinates, accuracy, evidence references and sync ID; unique client sync ID. |
| `inspections` | Engineer inspection evidence and verdict; project/date and engineer/date indexes. |
| `mediaassets` | File metadata, owner, project, capture time, GPS evidence and verification state; file bytes stay in storage. |
| `aiinsights` | Timestamped advisory results and supporting evidence; project/generatedAt index. |
| `fundtransactions` | Simulated allocations/disbursements, milestone and recorder; project/date index. |
| `notifications` | Recipient, type, read state and related resource; recipient/read/date index. |
| `delayreasons` | Project blocker category, responsible person, resolution deadline/status, escalation recipients and timestamps; indexed by escalation due state and project/status/deadline. |
| `auditlogs` | Append-only-by-application audit records; actor/date and resource/date indexes. |
| `syncrecords` | Idempotent offline request result and processing status; unique client submission ID. |

Physical progress and financial progress are calculated independently. Public response DTOs explicitly select fields; they do not serialize internal Mongoose documents directly. Adding the employee and citizen role values uses existing user documents and requires no database migration.

`backend/src/migrations/index.ts` records applied migrations in `schema_migrations`. Migration `20261223_create_delay_reasons` creates the delay reason collection and indexes. The API applies pending migrations after connecting; `npm run migrate` can apply them separately.
