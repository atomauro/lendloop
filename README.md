# LendLoop

A neighborhood tool-lending board. Neighbors list tools they are willing to lend, request to borrow from each other, and receive real-time notifications and automated return reminders.

> Borrow what you need. Lend what you don't.

## Stack

- **Frontend:** Next.js 16 (App Router), React, TypeScript, Tailwind CSS, Framer Motion, and Recharts
- **Authentication:** Clerk
- **Backend:** Convex real-time database, transactional mutations, scheduled functions, and file storage
- **Identity verification:** Didit
- **Automation:** n8n, self-hosted with Docker or on n8n Cloud
- **Hosting:** Vercel

## Architecture

```text
Browser ── Clerk session ──> Next.js (App Router)
   │                              │
   └──── Convex React client ─────┴──> Convex queries/mutations (authentication + RBAC)
                                          ├── Convex file storage
                                          ├── Convex notifications and cron jobs
                                          └── Convex scheduled actions
                                                    │ signed POST
                                                    ▼
                                               n8n workflows
n8n daily schedule ── signed GET ──> Convex HTTP /automation/overdue-loans
                   ── signed POST ─> Convex HTTP /automation/reminders
n8n error workflow ── signed POST ─> Convex HTTP /automation/failures
Convex action ─────────────────────> Didit verification session
Didit ─────────────── signed POST ─> Convex HTTP /didit/webhook
```

The frontend subscribes to Convex queries, so the catalog, personal views, notifications, and admin metrics update together. Convex stores users, tools, requests, loans, likes, comments, reviews, notifications, verification sessions, automation events, and audit logs.

## Features

- **Public catalog:** browse listings, filter by category, and see availability, ratings, and lender trust badges.
- **Listings:** create, edit, and remove tools with drag-and-drop uploads of up to five photos or short videos. Photos are compressed to WebP in the browser and displayed with responsive thumbnails, smooth loading states, and swipeable fullscreen galleries.
- **Borrowing:** select dates on an availability calendar, choose a pickup window, and send a request to the owner. Owners approve or decline requests and confirm returns.
- **Personal activity:** dedicated views for listings, outgoing requests, incoming requests, and loans, including loan progress.
- **Community:** save tools, post comments, leave reviews after returned loans, and preview neighbor profiles.
- **Administration:** standalone `/admin` console.
- **Mobile and accessibility:** mobile-first layout, bottom navigation, bottom-sheet dialogs, consistent back navigation, light and dark themes, and reduced-motion support.
- **Policies:** terms, privacy, cookie, and safety pages.

## Roles and access control

| Action | user | admin |
| --- | --- | --- |
| Create a listing | yes | yes |
| Edit or delete a listing | own only | any listing |
| Request to borrow | yes, not own tools | yes, not own tools |
| Approve or decline a request | only requests on own tools | same (no override) |
| Cancel a request | own requests only | own requests only |
| Mark a loan returned | only as the lender | any loan |
| Send a return reminder (once every 12 hours per loan) | only as the lender | any active loan |
| View all loans, manage Trusted Lender | no | yes |

Every check runs inside the Convex query or mutation (`convex/lib/auth.ts`, plus ownership checks in `convex/tools.ts`, `convex/requests.ts`, and `convex/loans.ts`). The UI hides controls for convenience only. Roles live in the Convex `users` table and are assigned on the server; the client can never choose its role.

Other server-side rules:
- Date ranges are validated (format, real dates, not in the past, at most 60 days).
- A request is rejected if it overlaps an active loan for the same tool. Approval re-checks overlap inside the same mutation. Convex mutations are serializable transactions, so two approvals racing for the same dates cannot both succeed.
- Approving a request automatically declines other pending requests that overlap it.
- A listing with an active loan cannot be deleted.
- Text inputs are trimmed and length limited on the server.

The `admin` role also manages user roles, suspends and reinstates accounts, reviews identity verification, and reads the audit log. Set `DEMO_AUTO_ADMIN=false` on the Convex deployment to restrict administrator access to verified Clerk emails in `ADMIN_EMAILS` and users promoted by an existing administrator. When this variable is not `false`, every signed-in user receives administrator access, which is suitable only for evaluation environments. Changing the variable does not automatically demote users who were already promoted.

## Administration and Didit KYC

- The standalone console at `/admin` provides overview KPIs and charts calculated from live records, user management, tools and loans, KYC verifications, and an audit log. User and tool detail pages are available at `/admin/users/[id]` and `/admin/tools/[id]`.
- Administrators can grant or remove the **Trusted Lender** badge, suspend or reinstate neighbors with a reason, and remove or restore listings. Every administrative action is recorded in `auditLogs`.
- Suspended users are blocked on the server from creating or editing listings, requesting and approving loans, liking, commenting, and reviewing.
- **Didit KYC:** `kyc.startVerification` creates a Didit session and stores it in `kycSessions`. Didit sends status updates to `POST https://<deployment>.convex.site/didit/webhook`. Convex verifies `X-Signature-V2` (canonical JSON) or `X-Signature` (raw body) using `DIDIT_WEBHOOK_SECRET`, and checks that `X-Timestamp` is recent.
- Configure `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`, and `DIDIT_WEBHOOK_SECRET` in the Convex deployment. Verification simulation is disabled when `DEMO_AUTO_ADMIN=false`.

## Notifications and loan lifecycle

The notification bell in the main header and the admin header updates in real time. Notifications cover new listings, comments and owner replies, borrow requests and decisions, returns, upcoming and overdue loans, identity verification, and Trusted Lender grants. Selecting a notification marks it as read and opens the related resource.

- **Dates:** loan start and return dates are inclusive UTC calendar days. A tool can be returned throughout its final day and becomes overdue at 00:00 UTC the following day. Pickup windows describe local handoff times agreed between neighbors.
- **Scheduled checks:** `convex/crons.ts` runs `loans:checkLoanDeadlines` every 6 hours in batches. The day before the return date (or on the return date if that check was missed), and again once the loan is overdue, both the borrower and the lender are notified. Timestamps on the loan prevent duplicate alerts, and becoming overdue creates an audit entry.
- **Manual reminders:** lenders and admins can send a polite return reminder. The server allows one reminder per loan every 12 hours.
- **Availability:** an overdue tool blocks the current day until it is returned. Requests whose dates have fully passed cannot be approved.
- **Optional external delivery:** set `NOTIFICATION_WEBHOOK_URL` in the Convex deployment to receive branded HTML and plain-text messages as JSON. The payload includes the recipient, notification, absolute link, subject, `html`, and `text`. Set `NOTIFICATION_WEBHOOK_SECRET` (or reuse `N8N_SHARED_SECRET`) to sign deliveries with the same HMAC format as n8n. Delivery uses the same SSRF checks, rejects redirects, and retries failures. User-supplied content is HTML-escaped.

## Automation with n8n

Exported workflows are in `n8n/workflows/`:

1. **Request notification** (`request-notification.json`): when a request is created, approved, declined, or cancelled, or a loan is returned, Convex schedules an action that POSTs a signed payload to the n8n webhook. The workflow verifies the signature, records the notification in the workflow execution log, and responds. This notification node can be replaced with an email, Slack, or Discord integration.
2. **Overdue reminders** (`overdue-reminders.json`): runs daily at 09:00 UTC, signs a GET to `/automation/overdue-loans` on Convex, sends one reminder per borrower, then signs a POST to `/automation/reminders` to write the reminder status back.
3. **Error handler** (`error-handler.json`): an Error Trigger workflow. Select it as the Error Workflow in the settings of the other two. It logs the failure and reports it to `/automation/failures`, which stores a failed automation event visible on the loan.

Reliability:
- Convex retries webhook delivery up to 4 times with exponential backoff (30s, 60s, 120s) and records `failed` if all attempts fail.
- n8n HTTP and notification nodes retry on failure (3 tries).
- Failed runs stay in the n8n execution history and are reported back to Convex, so nothing fails silently.

Security of the integration:
- Both directions use HMAC-SHA256 over `"<timestamp>.<METHOD>.<path>.<body>"`, sent as `x-lendloop-signature: sha256=<hex>` with `x-lendloop-timestamp`.
- Timestamps older than 5 minutes are rejected to limit replay. Comparisons are constant time.
- Secrets live only in Convex environment variables and the n8n container environment. The exported workflow JSON reads `$env.LENDLOOP_WEBHOOK_SECRET` and contains no secret values.
- Write-backs are idempotent: each reminder has the key `overdue:<loanId>:<reminderDate>`, enforced unique by lookup on the `by_key` index inside a mutation. A retry returns `duplicate` and never creates a second reminder, and a reminder already marked sent is never downgraded. The overdue list also skips loans already reminded that day. Request notifications use `request:<requestId>:<event>` and skip events already sent.

## Local setup

Requirements: Node.js, pnpm 10.34.5, a Clerk application, a Convex account, and Docker for n8n.

```bash
pnpm install
cp .env.example .env.local
```

1. **Clerk**: create an application and copy the publishable key and secret key into `.env.local`. In the Clerk dashboard, create a JWT template named `convex` (Clerk has a Convex preset). Copy the Frontend API URL.
2. **Convex**:
   ```bash
   pnpm exec convex dev
   ```
   This creates the deployment and writes `NEXT_PUBLIC_CONVEX_URL`. Then set the deployment variables:
   ```bash
   pnpm exec convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-slug>.clerk.accounts.dev
   pnpm exec convex env set ADMIN_EMAILS you@example.com
   pnpm exec convex env set N8N_SHARED_SECRET "$(openssl rand -hex 32)"
   pnpm exec convex env set N8N_REQUEST_WEBHOOK_URL http://host.docker.internal:5678/webhook/lendloop-request
   ```
   If Convex runs in the cloud, it cannot reach `localhost`. For local testing, expose n8n with a tunnel, or use n8n Cloud and set its production webhook URL.
3. **Next.js**:
   ```bash
   pnpm run dev
   ```
4. **n8n**:
   ```bash
   cd n8n
   # in n8n/.env or the shell: N8N_SHARED_SECRET (same as Convex), CONVEX_SITE_URL (https://<deployment>.convex.site), N8N_ENCRYPTION_KEY
   docker compose up -d
   docker compose exec n8n n8n import:workflow --separate --input=/workflows
   ```
   Open http://localhost:5678, set "LendLoop - Error handler" as the error workflow for the other two, and activate all three. Use the production webhook URL (`/webhook/...`, not `/webhook-test/...`) in `N8N_REQUEST_WEBHOOK_URL`.

Checks:

```bash
pnpm run typecheck
pnpm run lint
pnpm run build
pnpm run test:unit
```

## Environment variables

See `.env.example`.

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Next.js public | Public app URL for canonical links, social previews, sitemap and robots (defaults to `http://localhost:3000`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js | Clerk frontend |
| `CLERK_SECRET_KEY` | Next.js server | Clerk backend |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js | Convex client URL |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Trust Clerk JWTs |
| `ADMIN_EMAILS` | Convex | Comma-separated admin emails |
| `N8N_REQUEST_WEBHOOK_URL` | Convex | n8n request webhook |
| `N8N_SHARED_SECRET` | Convex and n8n | HMAC secret for both directions |
| `CONVEX_SITE_URL` | n8n | Convex HTTP actions URL |
| `N8N_ENCRYPTION_KEY` | n8n | Encrypts n8n credentials at rest |
| `DEMO_AUTO_ADMIN` | Convex | Set to `false` to restrict administrator access |
| `DIDIT_API_KEY` | Convex | Creates Didit verification sessions |
| `DIDIT_WORKFLOW_ID` | Convex | Didit verification workflow |
| `DIDIT_WEBHOOK_SECRET` | Convex | Verifies signed Didit webhook events |
| `APP_URL` | Convex | Public URL for Didit callbacks and notification links |
| `NOTIFICATION_WEBHOOK_URL` | Convex | Optional destination for branded notification delivery |
| `NOTIFICATION_WEBHOOK_SECRET` | Convex | Optional HMAC secret for notification delivery |

## Security and data minimization decisions

- Authorization is enforced in Convex functions, not only in the UI. Identity comes from the verified Clerk JWT, never from client arguments.
- The public catalog returns only the listing information needed for browsing and anonymizes visitor-facing owner names to a first name and last initial.
- Emails are stored for notifications but never returned to the browser. The admin neighbor list returns names only.
- n8n payloads carry only what a notification needs: event id, type, tool name, dates, and the recipient's name, email, and role. No other neighbors' data is included.
- Notification logs in n8n record whether an email is on file, not the email itself.
- Webhooks are signed in both directions, with timestamp freshness checks.
- Soft deletes keep loan history consistent for auditing.
- Security headers are set in `next.config.ts` (nosniff, frame deny, referrer policy, HSTS, permissions policy).
- Without Clerk and Convex configuration the app shows a setup notice instead of crashing, and no data is exposed.

## Initial catalog

After deploying Convex, optionally populate the catalog and lending history:

```bash
pnpm exec convex run seed:seedDemoData
```

The seed is idempotent and leaves existing user listings unchanged. It creates listings in every category with Wikimedia Commons photos and videos, along with bookings, returned loans, reviews, comments, and likes. When an account first signs in and has no activity, LendLoop creates initial listings and lending activity for that account once.

## Deployment

1. Configure the Convex deployment variables and deploy the backend with `pnpm exec convex deploy`.
2. Import the repository into Vercel using the Next.js preset, the install command `pnpm install`, and the build command `pnpm run build`.
3. Set `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` in the Vercel environments.
4. Register `https://<deployment>.convex.site/didit/webhook` in Didit.

Local environment files are ignored by Git. Store deployment credentials in the hosting provider's environment settings.
