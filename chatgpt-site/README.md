# Bio U Partner Desk on ChatGPT Sites

The public Site opens a labelled, fictional Nagpur programme. Select **Operating workspace** for real programme records and sign in with ChatGPT. The owner and named operations staff can create partners, campaigns and individual placements, approve deliverables, and review bookings. An independent finance user verifies settlement evidence. Signed-in partners see only their own information and explicitly assisted placements.

## Run and test

Use Node 24.12 or later in the 24.x line. This checkout has no npm package dependencies.

```sh
npm test
npm run dev
```

Local preview uses a fictional loopback owner and a separate SQLite database inside the ignored `.preview/` directory. The package builds a Worker at `dist/server/index.js`. The deployed Worker trusts the ChatGPT Sites identity headers supplied at the platform boundary. Publish the worker only behind that boundary. Use the separately supplied Node service for deployment on a host using Cloudflare Access.

## Programme routes

| Route | Behaviour |
| --- | --- |
| `/` | Public sample dashboard, reporting windows, placements, referral artwork, statements and documentation |
| `/portal` | Signed-in operating workspace, owner setup, named finance access, applications and partner-specific reporting |
| `/r/CODE`, `/q/CODE` | Live referral and QR landing pages |
| `/art/CODE/qr.svg`, `/art/CODE/barcode.svg` | Phone QR and Code 128 for the exact operating placement |
| `/sample/r/CODE`, `/sample/q/CODE` | Sample asset and browser-only booking rehearsal for its placement |
| `/api/integration/booking`, `/api/integration/aayug` | HMAC-signed source-system APIs compatible with the handoff clients |
| `/prototype`, `/p/CODE` | Original isolated booking and settlement workshop and its old referral links |

The Sites database uses relational D1 tables. Each business mutation validates state, queues its accounting and audit writes and commits them together using a revision guard. Reports use native parameterized D1 queries. The compiled example dataset is separate from operating records. The legacy sandbox retains its existing D1 table. All monetary fields use integer paise. QR encoder attribution is included.

In **Bookings**, operations can record a physical counter, camp or home-collection visit using the staff register reference and scanned or typed placement code. Reports and placement exports show these separately from website visits and bookings. The signed booking adapter can post the same attendance from a reception system.

## Operating configuration

| Sites variable | Value supplied through private deployment settings |
| --- | --- |
| `DESK_OWNER_EMAIL` | Verified owner sign-in email. The owner can grant named operations or finance access in Support & access. |
| `DESK_SESSION_SECRET` | At least 32 random characters for signing public visit intents and pseudonymous session matching. |
| `DESK_STOREFRONT`, `DESK_WHATSAPP` | Approved HTTPS booking destination and international WhatsApp Business number. |
| `DESK_BOOKING_SECRET`, `DESK_AAYUG_SECRET` | Distinct server signing keys. Configure each on the Site and its respective trusted sender. Missing keys fail closed. |
| `DESK_ENABLE_PERFORMANCE` | Defaults to false. Commercial review is required before enabling an eligible nonclinical arrangement. |

The default seven-day hold, ₹500 minimum and fifteen-day interval apply to this Sites release. Confirm commercial terms before accepting evidence or settling. For a change to those defaults, version, test and deploy the update in `desk/security.mjs`. This system records the result of external bank transfers. It does not initiate transfers.

See [the Sites cutover guide](desk/docs/SITES-CUTOVER.md), [business requirements](desk/docs/BUSINESS_REQUIREMENTS.md), [integration contracts](desk/docs/INTEGRATIONS.md) and [acceptance tests](desk/docs/ACCEPTANCE.md). The full credit and reconciliation rules are also available as an [editable document](desk/docs/Bio-U-Partner-BRD.docx).
