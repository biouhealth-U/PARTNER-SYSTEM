# Acceptance and go-live decision

Capture the tested commit and record results in your private release record. Unit tests and local API tests travel with the release. Live account, hardware, provider and reconciliation checks require Bio U's actual staging setup.

### Automated checks

Run `npm ci && npm test` on Node 24. The suites create fresh isolated databases and exercise real HTTP where marked. The D1 adapter tests execute the same SQL and transaction semantics against SQLite. Include a deployed Worker / D1 smoke test in staging.

| BRD coverage | Test suite and evidence |
| --- | --- |
| BR-01, BR-02, BR-09, BR-11 | [Programme tests](../tests/program.test.mjs): account linkage, application approval, two collaborators, unique assets, first origin versus credited booking, one fixed fee, daily metrics, support, partner-scoped data |
| BR-03, BR-04, BR-05 | [HTTP and integration tests](../tests/http.test.mjs): separate browser-visible page/view/click, signed checkout adapter, QR, canonical short code, scan channel, ordinary code without consent, WhatsApp enquiry deduplication |
| BR-06, BR-07 | [Commercial controls](../tests/controls.test.mjs), [programme tests](../tests/program.test.mjs) and [reservation recovery](../tests/outbox.test.mjs): approved spend cap, accepted quote, payer history, open/cancelled booking, separate payment and fulfilment, timeout and expiry |
| BR-08, BR-10 | [Accounting tests](../tests/program.test.mjs) and [commercial controls](../tests/controls.test.mjs): separate refund components, actual costs, durable provider references, holds, independent verification, failed transfer and post-settlement offsets |
| BR-12 | [Private routes and identity](../tests/http.test.mjs), [configuration](../tests/controls.test.mjs) and [durable delivery](../tests/outbox.test.mjs): signed account claims, scoped bot/booking privileges, immutable request identity, concurrent dispatchers and rollback with source data |

The release review also rasterized the generated QR and Code 128 SVGs and decoded them with an independent barcode reader. Physical printer settings, camera models and scanners still need a field test.

### Staging rehearsal

| Owner | Action | Pass condition |
| --- | --- | --- |
| Engineering | Deploy the tested commit on persistent staging storage; configure Access with distinct operations, finance and partner accounts. Open public referral on a signed-out phone. | Health is green. Public referral opens immediately. Private portal requires a verified identity. Different partners only see their own or explicitly assisted placements. |
| Operations | Create a creator, collaborator, Reel, Story, bio link and offline poster. Sign in from an unrelated browser and scan printed material. | Every QR points to the right public host and placement. The counter scanner enters the exact code. A shared post has one primary owner. |
| Engineering | Continue to website with measurement on, then repeat with measurement off; use a typed code on a second device. | Correct offer or ordinary price shown. Counts distinguish landing, consented visit and code-only bookings. No customer or lab data appears in partner views. |
| Operations / Aayug owner | Tap WhatsApp and close without sending, then send one genuine enquiry, retry its delivery, and finish a phone-bound checkout. | Tap alone yields zero enquiries. The inbound enquiry is counted once. Bot-assisted and staff bookings use the correct placement. |
| Checkout owner | Use the live-shaped catalogue for one family cart, one included collection and one charged collection; test a changed price and a first-offer conflict. | Confirmed amount exactly matches checkout/receipt in paise. One payer acquisition per order. Cancel/rebook, a staging restart and an aborted checkout leave no orphaned benefit. |
| Operations / finance | Record an actual staging receipt, completed service, a collection-only refund, a package refund and an incurred cost. Accept a fixed creator deliverable with zero conversions. | Collection-only refund changes receipts and preserves package commission. Paid completion waits for actual payment. Creator fee appears exactly once and uses the accepted evidence. |
| Finance | Prepare a statement, pause the partner, try the same preparer as verifier, record a failed test transfer and then reconcile an approved sandbox transaction. | Independent verifier required, no duplicate bank reference, prior earnings remain payable, every statement line reconciles. Post-payment refund offsets future balance. |
| Engineering | Interrupt event delivery, force an expired uncommitted checkout, restart staging and restore an online backup to an isolated volume. | Replayed events have one effect. Orders stay in source order. Released offers can be reused. Restored counts and latest transfer match the private control records. |
| Business owner | Review the first pilot cohort against receipts and approved budgets and disclosure evidence. | Agreement, cost, channel source, attributed new customers, contribution and outstanding balances can each be explained. Record the decision to expand, revise or pause. |

### Attended visit rehearsal

Have a customer present a creator's barcode at a counter or camp without buying. Authorised operations records the code, setting, entry method and one opaque visit reference. Check that the creator sees exactly one attended visit and that online visits, enquiries, bookings and earnings stay unchanged. Repeat the reference and confirm the count stays at one. Reuse it with different details and confirm the discrepancy reaches operations.

### Daily exception review

Check inactive/expired placements still receiving traffic, campaigns missing spend records, enquired-but-unbooked leads, pending or blocked event delivery, disputed attribution, unmatched receipts, outstanding negative balances and prepared transfers awaiting independent confirmation. Some signals live in the storefront outbox, source accounting or campaign tracker. Review those alongside the portal. Record the decision and owner for each exception before increasing campaign spend.
