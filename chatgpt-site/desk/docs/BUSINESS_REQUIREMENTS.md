# Business Requirements Document
## Bio U Partner Programme · Version 1.1 · 10 December 2026

**Business outcome.** Bio U should be able to answer “Which Nagpur partner, post or counter brought us a customer who completed and paid, and what contribution did that business earn?” A customer must be able to book at the correct price. A partner must be able to see where their credit and payout came from. Operations must be able to resolve mistakes without rewriting history.

**Delivery boundary.** This release supplies the operating application, shared database schema, partner assets, integrations, test suite and deployment instructions. Commercial approval, live identity and provider credentials, storefront release, bot release, actual bank transfers and field acceptance belong to the operating team. The existing public training prototype remains a separate environment.

### Actors and decisions

| Actor | What they do | What they see |
| --- | --- | --- |
| Customer or household payer | Follows a creator link, scans a QR, gives a code to staff, or books through WhatsApp or the website | Campaign identity, current checkout price and referral choice |
| Creator, influencer, social collaborator or agency | Uses a placement per platform and format, shares an asset, submits campaign evidence to operations | Own and explicitly assisted placement aggregates, own agreement and statement |
| Local partner | Pharmacy counter, society, gym, employer or event uses QR, printed barcode or spoken code | Own acquisition and settlement reporting |
| Operations | Approves partners, issues campaigns, records evidence or spend, reviews attribution, proposes settlements and resolves tickets | Programme records, exception queue, campaign economics and audit |
| Finance verifier | Compares prepared statement to bank or UPI evidence and records the outcome | Finance and reconciliation data. Verification requires a second named identity |
| Engineering and upstream systems | Maintain approved pricing, identity, order fulfilment, receipt/refund and provider event delivery | Only the minimum fields needed for their integration |

### Functional requirements and acceptance

| ID | Requirement | Observable acceptance |
| --- | --- | --- |
| BR-01 | Admit partners under their verified account. Support pending, active, paused and declined status. | An applicant can view application status. Operations can activate or pause them. Pausing stops new referrals and preserves earned balances. |
| BR-02 | Represent a collaboration as a primary partner, campaign and separately identified placements. | A Reel, Story, bio link, YouTube video and offline poster can carry different codes in the same campaign. An invited co-creator sees assist-only outcomes and earns no duplicate credit. |
| BR-03 | Generate usable materials automatically. | A share link and phone-camera QR work from an independent browser. Code 128 encodes the short uppercase code for a counter scanner. A typed code works without a prior web visit. |
| BR-04 | Measure each stage according to its evidence. | The dashboard separates native impressions, landing views, consented link/QR visits, outbound clicks, confirmed enquiries, bookings, paid-and-completed bookings and new customers. A WhatsApp click alone creates no lead. |
| BR-05 | Preserve attribution across website checkout, Aayug-assisted WhatsApp and staff entry. | A validated explicit code takes precedence over the most recent eligible visit. Original acquisition remains separately recorded. An operations correction requires a reason, preserves the charged price and reverses the old credit. |
| BR-06 | Respect authoritative pricing and unit economics. | The storefront sends server-priced merchandise, collection, catalogue version and the allowed acquisition spend. An offer above the cap falls back to ordinary pricing with attribution preserved. Fixed repeat eligibility and price are saved on reservation. |
| BR-07 | Handle family carts, first versus returning customers and abandoned checkouts. | One verified billing customer and one booking are counted per order, even for multiple patients. A quote reserves nothing. An expired uncommitted reservation or confirmed pre-service cancellation releases the first offer. |
| BR-08 | Base any permitted earnings on actual economic events. | Full payment and completed service are both required for a performance accrual. Collection charges do not enter its base. Package and collection refunds adjust their own components. An actual incurred cost is recorded even if the order is later cancelled. |
| BR-09 | Support a genuine fixed creative deliverable. | A reviewed agreement can earn one fee against evidence of delivery even with zero bookings. The expense is counted once. A second acceptance or reused agreement line is rejected. |
| BR-10 | Protect payouts and keep an intelligible statement. | Operations prepares a batch after the hold, minimum and cadence. Independent finance confirms a bank reference or records failure. Post-payment refunds carry forward. A paused partner can still be paid. |
| BR-11 | Explain channel economics and allow review. | Partner and date-specific reports show attributed volume, while operations can compare acquisition spend and contribution across campaigns. A partner can export their placement results and statement and raise a support request. |
| BR-12 | Support durable, private operation and fault recovery. | Restricted accounts only see their permitted records. Verified server inputs, event receipts, source-system outbox, reservation recovery, immutable accounting entries, backup and restore protect against restarts, timeouts and repeated delivery. |
| BR-13 | Count an attended counter, camp or home-collection visit even when there is no booking. | Authorised staff or the signed booking service records one opaque visit reference with a placement code or scanned QR. Retrying the same attendance counts once. A different placement or setting on the same reference raises a conflict. Partners see aggregate attendance. |

### Campaign and attribution policy

- Issue one code per placement. For an Instagram collaboration, put the Reel's code on the Reel, give the Story its own link sticker and assign a third code to the profile bio. An offline poster can use its own QR. A Code 128 counter scan is recorded when staff submit the booking as a barcode entry.
- The primary partner owns the commercial agreement. An optional co-creator receives visibility on that placement. Create separate contract lines for separate creative fees. Keep a single payable owner for each order.
- First and last consented visits have a 30-day attribution window. An active, explicitly supplied code can credit a booking on another device without a visit. First acquisition is recorded when an eligible first order is paid and completed. Known returning payers are excluded from new-customer counts.
- Unknown, expired and paused promotions have a regular booking route. Confirm an alternate price if a previously shown quote changes. A creator can hand out a code verbally or have it reposted. Code use establishes attributable credit, not proof that the promotion caused the sale.
- Social platforms own impression and reach data. Operations enters daily increments from a creator statement or platform export. Store a source label and date. Daily reach can overlap across dates and posts. Do not sum reach into a unique audience.
- An active collaboration can use tracking alone or an agreed fixed fee for a documented deliverable. Social partners, agencies, pharmacies and clinicians cannot receive case-based performance fees in this release. Pharmacies and clinicians are tracking-only. Performance is disabled by default even for supported nonclinical categories. Evaluate the exact arrangement and applicable advertising and medical rules before a paid launch. Record the approved agreement and deliverable rather than placing confidential contract text in the portal.
- For sponsored content, the campaign owner reviews the visible disclosure and the creative itself before release. A fixed fee still requires review of the actual arrangement. See the [ASCI influencer advertising guidelines](https://www.ascionline.in/the-asci-code-guidelines/) and the [NMC guidance on ethical advertising and professional referrals](https://dghs.mohfw.gov.in/uploads/assets/OahOjy6wickTqGkmIsSskCKWQGvccbLnO4EguaE2.pdf).

### Metrics and money

| Measure | Definition and use |
| --- | --- |
| Landing views | Rendered campaign page reported by the page script. The counter has no visitor ID. Reloads can count. Known preview clients and browser privacy signals are excluded. |
| Staff-confirmed visits | One attended encounter per opaque reception or collection reference. Record it on arrival, including a visitor who leaves without purchasing. Report it separately from online visits, enquiries and bookings. |
| Measured visits | Consented browser sessions by placement and link/QR channel, deduplicated within 30 minutes of activity. A shared device can represent multiple people. Ordinary bookings and codes continue with analytics off. |
| Confirmed enquiries | A unique upstream CRM enquiry reference. Native reach, page views and WhatsApp button taps alone do not qualify. |
| Paid completions | Bookings from the selected creation cohort that completed service, captured the full charge and retain a positive net receipt after refunds. |
| New customers | First verified paid completion for a previously unserved billing customer, attributed to its original acquisition placement. A fully refunded first completion drops out of this financial KPI. |
| Campaign acquisition cost | Earned partner fees plus other campaign spend divided by attributed new customers. No denominator yields a blank. Customer discounts already reduce receipts. |
| Campaign contribution | Captured receipts less both refund components, recorded variable costs, earned partner fees and other actual campaign spend. This is contribution before overhead. Costs arrive from operations. |
| Statement balance | Ledger earnings including reversals, less confirmed payouts. Holds, reviews, cadence and minimum affect when an amount can be prepared. |

Currency is INR, stored in integer paise. An operations-approved catalogue budget should account for the business's current lab and collection cost, cost to serve and minimum desired contribution. Never infer collection cost from the price charged to the customer. Campaign fees, printing and paid media are separate cost lines. Source events distinguish lab cost, collection cost and other incurred expense by a unique accounting line reference.

### Launch decisions and definition of done

| Owner | Decision or evidence needed |
| --- | --- |
| Business owner | Approve terms, repeat eligibility, first-offer policy, discount headroom and partner categories. The supplied seven-day hold, ₹500 minimum and 15-day interval are configurable pilot proposals. |
| Operations | Approve one creator brief and one offline placement, verify ad disclosures and code presentation, test on the actual phone and counter scanner, and agree who handles exceptions and refunds. |
| Finance | Approve private payee verification, reconciliation references, tax/invoice handling and statement timing. Keep payout account and tax details in the existing restricted finance process. |
| Engineering | Complete staging checkout and WhatsApp integration, reconcile booking and marketing counts against original sources, verify recovery, then enable launch traffic under an approved domain. |

Recommended first pilot: one creator with a Reel and Story, one offline partner, and one direct-booking control path. Reconcile the first ten paid completions individually. Expand after prices, verified payment, refunds and partner statements reconcile. Decide renewal on contribution and customer acquisition; judge incremental lift separately with a comparable unpromoted period or audience. The [acceptance checklist](ACCEPTANCE.md) maps these decisions to named tests and field checks.
