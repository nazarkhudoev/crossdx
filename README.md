# CrossDx

Patient side of CrossDx: phone sign-up, medical record uploads and a patient portal.
Built from the Figma file "CossDx" on the stack in `crossdx-technology-stack.md`
(Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, Drizzle, Better Auth, Zod, Vitest, Docker Compose).

## Run it

Requires Docker Desktop.

```powershell
docker compose up --build
```

Open http://localhost:3000. The first start installs dependencies and applies the database migrations.

### Signing in during development

No SMS is sent. With `SMS_PROVIDER=dev` the verification code is written to the server log
(`docker compose logs -f web`), and because `SMS_DEV_SHOW_CODE=true` it is also shown on the
"Check your phone" page. Set `SMS_DEV_SHOW_CODE` to `false` to hide it. To send real messages,
add a provider in `src/lib/sms/index.ts`.

## Tests

```powershell
docker compose exec web npm test          # unit and integration tests
docker compose exec web npm run typecheck
```

Integration tests use the separate `db-test` database, never the development one.

## Other commands

```powershell
docker compose exec web npm run db:generate   # create a migration after editing src/lib/db/schema.ts
docker compose exec web npm run db:migrate    # apply migrations
docker compose down                            # stop; add -v to also delete the database and uploads
```

To run without Docker, copy `.env.example` to `.env`, point it at your PostgreSQL, then
`npm install`, `npm run db:migrate`, `npm run dev`.

## What is in the app

| Page | Path |
| --- | --- |
| Landing | `/` |
| Sign up: phone, code, profile, first upload | `/sign-up`, `/sign-up/verify`, `/sign-up/profile`, `/sign-up/records` |
| Log in (same phone and code steps) | `/log-in` |
| Overview | `/portal` |
| Medical records: list, filters, search, upload | `/portal/records`, `/portal/records/upload` |
| Record view: preview, download, edit, delete | `/portal/records/[id]` |
| Sharing: list, new share, details, revoke | `/portal/sharing` |
| Activity, Profile | `/portal/activity`, `/portal/profile` |

Not built yet: second opinion requests, AI insights, "Receive from lab", and the staff side
(admins, case managers, specialists). A share records who may see which records and until when;
recipients cannot open records in CrossDx yet.

## Layout

```
src/app            routes, Server Actions (actions.ts), auth and download Route Handlers
src/components     UI components
src/lib/db         Drizzle schema and connection
src/lib/domain     plain rules: record categories, share status, phone numbers
src/lib/services   mutations, each in a transaction with an activity entry
src/lib/queries    database reads, always scoped to the signed-in patient
src/lib/files      upload validation by file signature
src/lib/storage    private file storage (local disk behind an interface)
src/lib/sms        verification-code sender (dev mode)
drizzle/           SQL migrations
tests/             unit and integration tests
```

Uploaded files are stored outside the web root (a Docker volume) and are only served by
`/api/records/[id]/file`, which checks that the signed-in patient owns the record.
