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

### Payments during development

`PAYMENT_PROVIDER=test` (the default) records payments without charging anything. On the
Payments page, **Create example invoice** (shown only in development) adds a $250.00 invoice to
pay. Card `4242 4242 4242 4242` with any future date and any 3-digit code succeeds; a card ending
in `0002` is declined, and one ending in `9995` fails for insufficient funds. The card number and
security code never leave the browser: only the brand, last four digits and expiry are sent.
Receipts are written to the server log instead of being emailed. To take real payments, add a
provider in `src/lib/payments/` and select it with `PAYMENT_PROVIDER`.

### Cases during development

After sign-up, a new patient goes straight into their first case. Scans are uploaded as a DICOM
folder (each file is sent separately, up to 200 MB per file and 4 GB per case); files that are not
DICOM are skipped. Files are grouped into series, each with a preview made from its first image and
the details read from the files (type of scan, series, date, patient name). Previews work for
uncompressed greyscale images; compressed (JPEG and similar) or colour series show an icon instead.

### Medical requests and cases

What the patient submits is a **medical request**; once the CrossDx team chooses its specialists it
becomes a **case** (the paid review). A case uses its request's id, so links keep working.

| | Statuses |
| --- | --- |
| Medical request | `draft` → `submitted` → `case_created`; or `cancelled` by the team |
| Case | `pending_payment` → `paid` → `preparing_review` → `under_review` → `report_preparation` → `completed`; or `cancelled` (before payment) / `refunded` (after payment) |
| Each specialist on a case | `assigned` → `reviewing` → `submitted`; or `declined` |

Who moves things on:

- **Patient:** Scans → Questions → Request (submit). Paying moves the case to `paid` and straight on
  to `preparing_review`.
- **Team** (at `/team`): chooses the specialists and the fee (creates the case and its invoice),
  starts the review, adds or declines specialists, writes and delivers the final report, cancels
  requests and cases. Cancelling a paid case refunds the payment.
- **Automatically:** when every specialist taking part (not declined) has submitted, the case moves
  to `report_preparation`. "Awaiting expert opinions" is not a status; it is worked out from the
  specialists' progress ("1 of 2 opinions in").

Every change is recorded in the case history (`case_event`), which the patient sees as a progress
timeline and the team as a full history. The patient gets an SMS (in development, written to the
server log) and a portal notice when specialists are chosen, the final report is delivered, or a
request or case is cancelled; portal-only notices when the review starts or a specialist asks a
question. Specialists' opinions are shown to the patient together with the final report.

### CrossDx staff: admins, case managers and specialists

Staff sign in with email and password at `/staff/sign-in` (patients keep signing in with their
phone). There is no public staff sign-up: an admin invites people from **Staff** (`/team/staff`),
and the invitee opens the one-time link (valid 7 days) to set a password. No email is sent yet, so
the admin copies the link shown after inviting and sends it themselves.

| Role | Can |
| --- | --- |
| Admin | Everything a case manager can, plus invite and deactivate staff and read the access log |
| Case manager | Requests and cases at `/team`: choose specialists and fees, start reviews, add or decline specialists, open reports and scans, write and deliver final reports, cancel and refund |
| Specialist | Only their own cases at `/specialist`, once the review has started: accept or decline, read the reason, questions and reports, open scans in the viewer, write the opinion with annotated images, ask the patient questions, submit |

**The first admin.** With the app running, create an invitation from the command line and open
the link it prints:

```powershell
docker compose exec web npm run staff:invite-admin -- you@example.com "Your Name"
```

A specialist invited by an admin gets a specialist profile (specialty, subspecialty, position), or
is linked to one already on the list, so cases can be assigned to them. On the team's case page,
specialists without an account are marked: they can't sign in to write an opinion until invited.

**Scan viewer.** Staff open a series from the case page: scroll through slices (mouse wheel or arrow
keys), adjust brightness and contrast, and mark findings with arrows and circles. A specialist can
add the slice as they see it, marks included, to their opinion; pictures can also be uploaded.
Uncompressed greyscale DICOM is shown; for compressed or colour images the viewer offers the
original DICOM file to open elsewhere.

**Access log.** Every time staff open a case, a report, a scan series or download a file, it is
recorded (who, role, what, when). Admins see it at `/team/access-log` and per case on its page.
Deactivating a staff member signs them out everywhere.

Report summaries are off by default (`SUMMARY_PROVIDER=none`). With `SUMMARY_PROVIDER=anthropic` and
an `ANTHROPIC_API_KEY` in a `.env` file, each uploaded report is sent to Anthropic's Claude API for a
two-sentence description of the document. Only turn this on once sending patients' documents to
Anthropic is covered by your privacy policy and agreements.

For trying the flow without specialist accounts, the team's case page has a **Write example
opinions (development)** button (test mode only) that submits an example opinion for every
specialist still working and asks the patient a question.

### DICOM viewer

`/dicom-viewer` is a standalone PACS-style DICOM viewer built on Cornerstone3D 5.20
(`@cornerstonejs/core`, `tools`, `dicom-image-loader`) and dicom-parser. It is independent of
requests, cases and accounts: files are opened from the user's computer (files, a folder, or
drag and drop) and are read in the browser, never uploaded. It needs WebGL 2.

- Import: files are parsed in web workers (header only), grouped by patient, study and series,
  and ordered by position along the slice normal (not by file name). Unreadable, truncated and
  non-DICOM files are listed with the reason. Compressed images (JPEG baseline and lossless,
  JPEG 2000, HTJ2K, JPEG-LS, RLE, deflate) are decoded by Cornerstone's WebAssembly codecs.
- Viewing: layouts 1×1, 1×2, 2×1, 2×2, 1×3, 3×3, with a different series in each viewport,
  maximise/restore, synchronised scrolling, window/level (mouse, CT presets, typed values),
  zoom, pan, free and 90° rotation, flips, invert, fit, actual size, orientation markers, cine.
- MPR (axial, coronal, sagittal with crosshairs), MIP / MinIP / average slabs and 3D volume
  rendering, reconstructed from the slices on the GPU, for evenly spaced greyscale series.
- Measurements: length, bidirectional, angle, Cobb angle, rectangle, ellipse, circle and
  freehand ROIs (area, mean, min, max, SD), probe, arrow and text. Exports: PNG of a viewport,
  measurements as CSV, JSON or DICOM SR (TID 1500), original files unchanged (one or a series zip).
- Specialists open a case's scans in it from the case page ("Open in DICOM viewer", or "Open
  all in DICOM viewer"): `/specialist/assignments/[id]/dicom-viewer`. It loads the case's
  original files (same access rules as the case; one access-log entry per series), and while
  the specialist is reviewing, **Add to opinion** saves the active viewport with its
  measurements into their draft opinion. Original-file export is off there: downloads stay on
  the case page, where each one is logged. The earlier simple viewer remains as "Quick view".
- Code: `src/app/dicom-viewer`, `src/components/dicom-viewer`, `src/lib/dicom-viewer`.

Limitations: segmented-palette colour images (rare ultrasound files) can't be decoded by the
loader and show a message; annotations drawn on MPR planes aren't included in DICOM SR (they
don't belong to one source image); presentation states (GSPS) aren't written; annotations last
until the page is closed.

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
| Sign up: phone, code, profile | `/sign-up`, `/sign-up/verify`, `/sign-up/profile` |
| New case: scans and reports, questions, request | `/cases/[id]/scans`, `/questions`, `/request` |
| Payment once the team has chosen the specialists | `/pay/[id]` |
| Staff sign-in and invitations | `/staff/sign-in`, `/staff/invite/[token]` |
| Case managers and admins: requests and cases, scan viewer | `/team`, `/team/requests/[id]`, `/team/requests/[id]/viewer` |
| Admins: staff and access log | `/team/staff`, `/team/access-log` |
| Specialists: my cases, a case, quick viewer, DICOM viewer | `/specialist`, `/specialist/assignments/[id]`, `.../viewer`, `.../dicom-viewer` |
| Log in (same phone and code steps) | `/log-in` |
| My Cases (All, Active, Complete) | `/portal` |
| Case: request details, experts' questions, experts' reports | `/portal/cases/[id]` |
| Medical records: list, filters, search, upload | `/portal/records`, `/portal/records/upload` |
| Record view: preview, download, edit, delete | `/portal/records/[id]` |
| Sharing: list, new share, details, revoke | `/portal/sharing` |
| Payments: invoices due and history | `/portal/payments` |
| Checkout and receipt for one invoice | `/pay/[id]` |
| Activity, Profile | `/portal/activity`, `/portal/profile` |
| DICOM viewer (standalone, files stay in the browser) | `/dicom-viewer` |

Not built yet: sending invitation and notification emails, password reset for staff, previews of compressed DICOM images, AI insights and "Receive from lab". A share records who may see which records and until when;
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
src/lib/payments   payment provider interface and test-mode provider
src/lib/files      upload checks, including DICOM
drizzle/           SQL migrations
tests/             unit and integration tests
```

Uploaded files are stored outside the web root (a Docker volume) and are only served by
`/api/records/[id]/file`, which checks that the signed-in patient owns the record.
