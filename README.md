# LendLoop

A neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow from each other, and get automated notifications and overdue reminders handled by n8n.

> Borrow what you need. Lend what you don't.

## Stack

- Next.js (App Router) and TypeScript
- Clerk for authentication
- Convex for data and backend logic
- n8n (self-hosted with Docker, or n8n Cloud) for workflow automation
- Tailwind CSS for the UI

## Features

**Public page (`/`)**
- LendLoop name and tagline.
- Read-only list of tools that are available right now, showing only name and category. The query never returns owner details or ids.
- "Sign in to lend or borrow" button wired to Clerk.

**Signed-in board (`/board`)**
- All tools with availability (`available`, `reserved`, `lent out`), filterable by category.
- List a tool with name, category, condition, and short description. Edit or delete your own listings.
- Request to borrow a tool for a date range, with an optional note.
- My listings, My requests, Incoming requests, and Loans views.
- Owners approve or decline incoming requests. The lender marks a loan as returned.
- Admin view: remove any listing, see all loans, mark neighbors as Trusted Lender.
- Bonus: each loan shows recent automation activity, for example "Overdue reminder sent 2 days ago".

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

Every check runs inside the Convex query or mutation (`convex/lib/auth.ts`, plus ownership checks in `convex/tools.ts`, `convex/requests.ts`, and `convex/loans.ts`). The UI hides controls for convenience only. Roles live in the Convex `users` table. A user becomes admin only when their verified Clerk email is listed in the `ADMIN_EMAILS` deployment variable, so the client can never choose its role.

Other server-side rules:
- Date ranges are validated (format, real dates, not in the past, at most 60 days).
- A request is rejected if it overlaps an active loan for the same tool. Approval re-checks overlap inside the same mutation. Convex mutations are serializable transactions, so two approvals racing for the same dates cannot both succeed.
- Approving a request automatically declines other pending requests that overlap it.
- A listing with an active loan cannot be deleted.
- Text inputs are trimmed and length limited on the server.

## Data model

- `users`: Clerk id, token identifier, display name, email (server-side only, used for notifications), role, trustedLender.
- `tools`: owner, name, category, condition, description, soft-delete flags.
- `requests`: tool, borrower, lender, date range, status (`pending`, `approved`, `declined`, `cancelled`), optional message and preferred pickup window.
- `loans`: created on approval, status `active` or `returned`, pickup window carried over from the request, and reminder timestamps. Overdue is derived from the end date.
- `notifications`: private, per-user notifications with read timestamps. Each user can only read and update their own.
- `automationEvents`: automation activity with a unique `idempotencyKey`, kind, status, and links to the loan or request.

## Notifications and loan lifecycle

The notification bell in the main header and the admin header updates in real time. Notifications cover new listings, comments and owner replies, borrow requests and decisions, returns, upcoming and overdue loans, identity verification, and Trusted Lender grants. Selecting a notification marks it as read and opens the related resource.

- **Dates:** loan start and return dates are inclusive UTC calendar days. A tool can be returned throughout its final day and becomes overdue at 00:00 UTC the following day. Pickup windows describe local handoff times agreed between neighbors.
- **Scheduled checks:** `convex/crons.ts` runs `loans:checkLoanDeadlines` every 6 hours in batches. The day before the return date (or on the return date if that check was missed), and again once the loan is overdue, both the borrower and the lender are notified. Timestamps on the loan prevent duplicate alerts, and becoming overdue creates an audit entry.
- **Manual reminders:** lenders and admins can send a polite return reminder. The server allows one reminder per loan every 12 hours.
- **Availability:** an overdue tool blocks the current day until it is returned. Requests whose dates have fully passed cannot be approved.
- **Optional external delivery:** set `NOTIFICATION_WEBHOOK_URL` in the Convex deployment to receive branded HTML and plain-text messages as JSON. The payload includes the recipient, notification, absolute link, subject, `html`, and `text`. Set `NOTIFICATION_WEBHOOK_SECRET` (or reuse `N8N_SHARED_SECRET`) to sign deliveries with the same HMAC format as n8n. Delivery uses the same SSRF checks, rejects redirects, and retries failures. User-supplied content is HTML-escaped.

## Automation with n8n

Exported workflows are in `n8n/workflows/`:

1. **Request notification** (`request-notification.json`): when a request is created, approved, declined, or cancelled, or a loan is returned, Convex schedules an action that POSTs a signed payload to the n8n webhook. The workflow verifies the signature, sends a notification (a logged mock by default, easy to swap for email, Slack, or Discord), and responds.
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

## Architecture

```
Browser ── Clerk session ──> Next.js (App Router)
   │                              │
   └──── Convex React client ─────┴──> Convex queries/mutations (auth + RBAC here)
                                          │ scheduler
                                          ▼
                                   Convex action ── signed POST ──> n8n webhook (request notification)
n8n daily schedule ── signed GET ──> Convex HTTP /automation/overdue-loans
                   ── signed POST ─> Convex HTTP /automation/reminders (idempotent write-back)
n8n error workflow ── signed POST ─> Convex HTTP /automation/failures
```

## Security and data minimization decisions

- Authorization is enforced in Convex functions, not only in the UI. Identity comes from the verified Clerk JWT, never from client arguments.
- The public query returns only `name` and `category`.
- Emails are stored for notifications but never returned to the browser. The admin neighbor list returns names only.
- n8n payloads carry only what a notification needs: event id, type, tool name, dates, and the recipient's name, email, and role. No other neighbors' data is included.
- Notification logs in n8n record whether an email is on file, not the email itself.
- Webhooks are signed in both directions, with timestamp freshness checks.
- Soft deletes keep loan history consistent for auditing.
- Security headers are set in `next.config.ts` (nosniff, frame deny, referrer policy, HSTS, permissions policy).
- Without Clerk and Convex configuration the app shows a setup notice instead of crashing, and no data is exposed.

## What I would change for production

- Send real notifications (email through a provider, or Slack/Discord) from n8n, with templates and unsubscribe handling.
- Store the HMAC secret in a secrets manager and rotate it, supporting two active secrets during rotation. Add a nonce or event id cache for stricter replay protection.
- Put n8n behind HTTPS with authentication, restrict the webhook by IP or network policy where possible, and back up its database and encryption key.
- Add rate limiting on request creation and webhook endpoints.
- Add structured logging with correlation ids (request id, loan id, execution id) and error monitoring such as Sentry.
- Use the neighbor's time zone for "today" and overdue calculations instead of UTC dates.
- Add borrower confirmation of returns, pickup coordination, and dispute handling.
- Add automated tests against a Convex test backend (`convex-test`) for every permission path, and end-to-end tests with Playwright.
- For a healthcare or compliance setting: tenant isolation, least-privilege roles, immutable audit logs, retention and deletion policies, encryption review, and vendor checks so third parties never receive unnecessary personal data.


## Photos, calendar, and community features

- Listings can include up to 5 photos or short videos (JPG, PNG, WebP up to 8 MB; MP4, WebM up to 25 MB), uploaded with drag and drop into Convex storage. Demo listings may also link https media from upload.wikimedia.org.
- Borrow requests use a month calendar: drag across days or click a start day and an end day. Booked days are blocked.
- Neighbors can save tools, ask questions on a listing, and leave a 1–5 star review after a returned loan.

## Demo data

After deploying Convex:

```bash
npx convex run seed:seedDemoData
```

The seed is idempotent. If the demo listings already exist, it changes nothing and does not touch real listings. It adds 8 tools with Wikimedia Commons photos and two short clips, upcoming approved bookings, returned loans with reviews, comments, and likes.

## Demo admin role

By default every signed-in user receives the admin role so a demo can open the Admin view from the header. Set `DEMO_AUTO_ADMIN=false` in the Convex deployment environment for a strict lockout where only verified emails in `ADMIN_EMAILS` become admins. `requireAdmin` still enforces admin-only functions.

## Admin console, trust badges, and Didit KYC

- The header **Admin** button opens the standalone console at `/admin` (Overview KPIs and charts, Users, Tools & Loans, KYC Verifications, Audit Log), with detail pages at `/admin/users/[id]` and `/admin/tools/[id]`.
- Admins can change roles, grant or remove the **Trusted Lender** seal, suspend or reinstate neighbors with a reason, review KYC status manually, and remove or restore listings. Every admin action is written to `auditLogs`.
- Suspended neighbors are blocked on the server (`requireActiveUser`) from listing, editing, requesting, approving, liking, commenting, and reviewing.
- **Didit KYC**: `kyc.startVerification` creates a Didit session and stores it in `kycSessions`. Didit posts status updates to `POST https://<deployment>.convex.site/didit/webhook`, which verifies `X-Signature-V2` (canonical JSON) or `X-Signature` (raw body) with `DIDIT_WEBHOOK_SECRET` and a fresh `X-Timestamp`. In demo mode (`DEMO_AUTO_ADMIN` not `false`), a **Sandbox demo simulation** button lets reviewers see the approved state without a real ID.
- Set `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`, and `DIDIT_WEBHOOK_SECRET` in the Convex deployment environment.
- On phones, dialogs open as bottom sheets and a bottom toolbar switches between Catalog, Listings, Requests, Loans, and Admin. Catalog filters open in a bottom-sheet drawer.
