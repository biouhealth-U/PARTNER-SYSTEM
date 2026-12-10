# Implementation and launch runbook for Mohit

**Start by shipping the partner service to staging, then wire a single creator placement through both live-shaped booking channels.** Confirm attribution and accounting against source records before inviting partners or approving a payout. The project has zero runtime npm dependencies.

### 1. Run the release

```sh
git clone https://github.com/biouhealth-U/PARTNER-SYSTEM.git
cd PARTNER-SYSTEM
npm ci
npm test
npm run dev
```

Open [the local portal](http://127.0.0.1:4300/portal) and [the example campaign](http://127.0.0.1:4300/q/DEMOREEL). The local runner seeds one fictional creator. It only listens on loopback. Its sample destinations are deliberately inert. Use `npm start` with the production configuration for staging and production. The production entry point has no identity bypass and does not seed demo data.

### 2. Provision isolated staging

Use the supplied [Render Blueprint](../render.yaml), or run the service on an equivalent Node 24 host with a durable local volume. A single Node process owns one persistent SQLite database in WAL mode. Do not place the file on the ephemeral application filesystem, scale the service horizontally or deploy it as a serverless function. The current architecture suits a single-region pilot. Record actual peak write throughput before increasing campaign volume. For multiple writers or high availability, migrate the relational tables and transactional logic to a managed database first.

Use separate staging and production domains, disks, Access applications and integration secrets. A staging example is `partners-staging.example.invalid`. Set the actual public HTTPS origin before issuing permanent QR artwork: printed codes embed that origin. Connect the approved Bio U storefront path and WhatsApp business number from the private deployment record. Do not put them in a public issue along with provider keys or customer information.

| Variable | Requirement |
| --- | --- |
| `PUBLIC_ORIGIN` | Exact HTTPS scheme and host for partner assets and forms, with no path |
| `STOREFRONT_URL`, `WHATSAPP_NUMBER` | Approved catalogue/booking destination and international digits for Bio U's verified business number |
| `CF_ACCESS_ISSUER`, `CF_ACCESS_AUD` | Cloudflare Access team origin and the exact application audience covering all private portal paths |
| `OPS_EMAILS`, `FINANCE_EMAILS` | Comma-separated named accounts. Include a verifier separate from the individual preparing the transfer |
| `BOOKING_SECRET`, `AAYUG_SECRET`, `SESSION_SECRET` | Three independently generated secrets of at least 32 random characters. Install each only where it is needed |
| `CUSTOMER_KEY_SECRET` | Separate lookup key on the trusted booking identity backend. It maintains first-customer identity across channels. Keep stable and rotate with a coordinated mapping migration |
| `DB_PATH` | Persistent disk path, default `/var/data/partners.sqlite` |
| `HOLD_DAYS`, `MIN_PAYOUT_PAISE`, `PAYOUT_INTERVAL_DAYS` | Configurable proposals, default 7 days, 50,000 paise and 15 days. Approve before use |
| `ENABLE_PERFORMANCE` | Defaults to false. With approval it allows eligible nonclinical contracts. Turning it off suppresses future rates; existing booked terms retain their historical accounting |
| `PORT` | Supplied by the host. The default is 10000 |

Put Cloudflare Access in front of `/portal`, `/api/dashboard`, `/api/export`, `/api/statement` and `/api/action` with the same audience. Operations and finance should have company-managed identities and MFA. Choose a verified email identity method for applicants and partners. Link an approved account by email during onboarding. Test a new applicant with a different account from the owner. The origin verifies Access's signed JWT, issuer, audience and expiry on every private request. A proxy-supplied email alone does not authenticate a user.

Leave `/r/*`, `/q/*`, `/art/*`, `/static/*`, `/open/*`, `/visit/*` and `/go/*` accessible to the public. Keep `/healthz` available to the host. Allow only the HMAC-protected server endpoints under `/api/integration/*` for the booking and bot traffic. At the edge set reasonable request limits for public counting and onboarding, preserving normal scanner, messaging and storefront traffic. A public referral page must never trigger an Access sign-in prompt. Preserve the signed assertion header for the protected origin. Configure host logging to exclude cookies, signed headers, request bodies, checkout query parameters and patient data.

References: [Cloudflare Access application token verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [Render persistent disks](https://render.com/docs/disks) and [Node SQLite](https://nodejs.org/api/sqlite.html).

### 3. Integrate consumers

- **Storefront.** Apply `integrations/outbox.sql` to staging D1. Wire cart capture, server quote, accepted reservation, atomic booking commit, recovery and outbox delivery in [the integration contract](INTEGRATIONS.md). Add a field for manual code entry to website and staff checkout. Capture the hardware scan gesture as barcode entry. Display any changed price before final confirmation.
- **Aayug.** Persist the parsed placement in the existing verified conversation and phone-bound checkout handoff. Count an enquiry only from an inbound confirmed booking enquiry. Use the separate restricted bot key. Exercise website, in-bot, and bot-to-website checkout with the same billing identity.
- **Fulfilment and finance.** Map actual collection, service completion, receipts, refunds and costs from source records. A paid-at-service booking starts with zero captured. Ask operations how a cancelled collection and lab costs are posted. Use an opaque billing reference and independent accounting line IDs.
- **Source recovery.** Schedule `drainOutbox` and `releaseExpired` in the existing Worker. Alert on blocked jobs, stale reservations and oldest pending event. During a partner service outage, preserve an accepted offer for retry; customers may choose the ordinary price explicitly. For direct orders, persist canonical facts and backfill. Never display a discount the booking system cannot honour.

### 4. Operate the programme

1. Operations invites the partner to apply or creates an account for its verified email. Confirm their public display name and platform handle. Configure the primary commercial owner and any co-creator assist.
2. Create a dated campaign and a separate placement for each Reel, Story, bio link, video, society poster or shop counter. Give the creator the specific short link and code; download the matching QR and Code 128 assets from the portal. Keep printed QR high contrast with the white border intact.
3. For a fixed sponsorship, log the private agreement-line reference. Once the deliverable is accepted, add a public permalink without access tokens. For an ephemeral Story, save evidence in the restricted campaign folder and enter an opaque reference such as `evidence:STORY-001`. Keep access tokens, personal details and the evidence itself in approved private storage. Record paid media, printing and other third-party spend as separate expenses. Do not enter an accepted sponsorship again as campaign spend.
4. Review the placement report and native daily counts. Capture daily native *increments* for the same reporting day and record their source. Replace a prior daily snapshot if the creator supplies a correction. Review each exception or correction with a reason. Accounting reverses old payee credit when applicable and keeps original acquisition.
5. Operations prepares an eligible statement. Finance checks the payee using the existing restricted vendor process, checks bank evidence and records the exact transfer reference. Portal actions record bank outcomes and never initiate a bank transfer. A failure releases lines for a later batch. If the bank already moved the exact prepared amount just before a refund, the verifier can record a bank-matched exception with evidence and a reason; the offset remains for the next statement. Never retry a transfer whose outcome is unknown.
6. Export placement results and statement lines as required. Partner and assisted views exclude private unit costs, free-text review notes and customer identifiers. Tickets and free-text fields are for programme operations. Do not insert reports, customer contact information or bank details.

Record confirmed physical visits at the point of attendance, even if the visitor leaves before booking. A repeated attendance reference is safe to submit. Compare the location register with the staff-confirmed visit count before measuring campaign performance.

### 5. Back up, monitor and recover

- **Health and logs.** Monitor `GET /healthz` and server errors. Alert on old or blocked storefront events, repeated invalid signatures, overdue uncommitted reservations, low disk space, evidence or cost gaps, and prepared transfers awaiting bank reconciliation. Dashboard profitability relies on posted actual costs. Monitor source-side completion of cost posting before renewing a campaign.
- **Backup.** On the instance owning the disk, use `DB_PATH=/var/data/partners.sqlite npm run backup -- /var/data/partners-backup-YYYYMMDD.sqlite` with a fresh filename. The command uses the online SQLite backup API and verifies integrity. Schedule regular snapshots and encrypted off-instance copies with access restricted to the operating team. A same-disk copy alone does not cover volume loss. Test an actual restore onto a different disk.
- **Restore.** Stop partner writes, take a final backup where possible, and point an isolated process at the restored copy. Confirm integrity, migration versions, latest order and last confirmed transfer against authoritative records. Reconcile newer bank transfers and source events before enabling settlement. Replaying a prior transfer without reviewing bank evidence risks paying twice.
- **Privacy.** Schedule `DB_PATH=/var/data/partners.sqlite npm run retention` daily on the mounted instance. It erases the browser-session matching field after 31 days while retaining historical counts. Use production-appropriate retention for keyed customer history, finance, support records and backups, agreed with Bio U's data owner. Honour optional tracking choices; do not feed referral or order-level identifiers to native social analytics.
- **Capacity.** Load-test a busy campaign mix with the expected peak, back up during writes, and test a restart. SQLite and a single disk imply a service interruption during some operational changes. Define business recovery targets and alert thresholds using observed pilot traffic.
- **Rollback.** Turn off storefront and bot referral entry or pause the affected campaign while preserving ordinary-price booking. Stop preparation of new transfers if reconciliation is uncertain. Keep accepting/retrying events for existing orders. Record deployed commits and back up the DB. Only roll application code back to a schema-compatible version; restore a database only with an explicit reconciliation point. Never replace an operating database with the synthetic local demo.
- **Key rotation.** Coordinate booking or bot secret changes with the corresponding sender, pause dispatch during the switch and replay from its outbox. Session-secret rotation expires old public visit intents and browser matching. Customer identity-key rotation requires a separate controlled migration to avoid duplicate first-customer offers.

### 6. Release ownership

Engineering installs and verifies the service plus both consumers. Operations verifies each campaign asset, commercial terms, private data boundaries, fulfilment and support. Finance verifies two-person settlement and a refund offset. The business owner accepts the pilot budget and first reconciled cohort. Mark the [field acceptance checklist](ACCEPTANCE.md) with the build SHA, date, testers and outcomes in the team's private release record. The public source repository should contain no live credentials, case identifiers, evidence links with tokens or bank information.
