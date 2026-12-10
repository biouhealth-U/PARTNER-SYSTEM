# Integration contracts

The partner service owns placements, attribution, agreed terms, creator deliverables and partner accounting. Bio U's current storefront owns pricing, verified customer identity and the canonical order. The collections or accounting system owns payment, refunds and actual costs. Aayug owns its verified inbound message and CRM enquiry. Keep the clinical database outside this path.

## Storefront and admin checkout

Reviewed storefront reference: [booking page source](https://github.com/biouhealth-U/biou-website/blob/8cb668609473116cc65a2d5b2b497ce118328200/components/booking-form.tsx), [server order handler](https://github.com/biouhealth-U/biou-website/blob/8cb668609473116cc65a2d5b2b497ce118328200/app/api/orders/route.ts), [selection pricing](https://github.com/biouhealth-U/biou-website/blob/8cb668609473116cc65a2d5b2b497ce118328200/lib/selection-pricing.ts) and [WhatsApp handoff](https://github.com/biouhealth-U/biou-website/blob/8cb668609473116cc65a2d5b2b497ce118328200/app/api/whatsapp/booking/route.ts). Verify the active deployment branch before editing. The reviewed checkout sends website orders to `/api/orders`, sends staff orders to `/admin/api/bookings` and can take payment at service.

1. Vendor the `integrations/` modules into server-side code. Apply `integrations/outbox.sql` to the **storefront D1 database**. Store `BOOKING_SECRET` only on the trusted booking server and the partner service. Create a separate `CUSTOMER_KEY_SECRET` on the customer identity backend. Configure the same canonical billing identity for web, staff and WhatsApp handoffs.
2. In the request that opens the public catalogue, call `landingTouch(request.url)` and `landingCode(request.url)`. Store the opaque touch in `rememberTouch` inside a signed cart or server session. Without optional measurement, the user's “Use this code” button supplies `bu_ref` instead. Keep that code as an operational checkout choice with `entryMethod: 'promotion_button'`. Validate it at quote time. Clean the query string before sending URLs to analytics. Retain a visible field for a different explicit code or removing the promotion.
3. At the final pricing step, load the current retail catalogue **on the server**, reprice the whole submitted cart, and separate `subtotal` and `collection`. The reviewed pricing helper uses rupees. Convert each aggregate to integer paise once. Use an opaque basket or catalogue reference, even for a multi-patient booking. Check historical completed orders in the canonical customer store; if identity or history is unavailable, preserve the booking and use tracking-only terms conservatively.
4. Send a signed quote and show the customer the discount and exact total. For an offer above the approved spend budget, return the ordinary price with the placement still credited. For an invalid code, let the customer replace or remove it. Never assume a fixed catalogue price or universal home collection charge.
5. Generate and persist a stable order reference before reserving. Stage the exact accepted intent in D1, reserve it through the partner service, then insert the real order and the commit marker in the same D1 transaction. This ensures the displayed discount and the reservation cannot diverge silently. Give an uncommitted checkout an explicit deadline such as 30 minutes. If a timeout is ambiguous, look up the source order and retry the same durable intent.
6. Reuse the verified checkout route for assisted bookings. Mark a physical Code 128 scan `channel: 'staff', entryMethod: 'barcode'`. A manually keyed code uses `manual`. A code from Aayug uses `channel: 'whatsapp', entryMethod: 'whatsapp_code'`. A scan of a 1D symbol by itself creates no web visit.
7. For every canonical collection, fulfilment, cash/digital receipt, component refund and incurred cost, insert the corresponding event into the D1 outbox in the **same transaction** as the source change. Apply these hooks to ordinary direct orders too so first-customer history stays accurate. Direct booking can use the ordinary-price fallback during an integration outage and backfill from the same durable source.

### Example checkout

```js
import {checkoutBridge, checkoutIntent} from './integrations/booking.mjs';
import {stageIntent, reserveStaged, commitReservationStatement} from './integrations/reservations.mjs';

const bridge = checkoutBridge({origin: env.PARTNER_ORIGIN, secret: env.BOOKING_SECRET});
const intent = await checkoutIntent({
  customerSecret: env.CUSTOMER_KEY_SECRET, customerId: verifiedBillingAccountId,
  priorCompleted: hasHistoricalCompletedOrder, cart: savedAttribution, channel: 'website',
  code: explicitCode || savedPromotionCode,
  entryMethod: explicitCode ? 'manual' : 'promotion_button',
  catalog: {
    sku: opaqueBasketId, version: approvedCatalogVersion,
    packagePaise: Math.round(serverPrice.subtotal * 100),
    collectionPaise: Math.round(serverPrice.collection * 100),
    maxAcquisitionSpendPaise: approvedSpendCapForCart
  }
});
const quote = await bridge.quote(intent);
// Persist the exact quote that the customer has accepted before executing the next step.
await stageIntent(env.DB, orderKey, intent, quote, Date.now() + 30 * 60 * 1000);
await reserveStaged(env.DB, bridge, orderKey);
await env.DB.batch([insertCanonicalOrder, commitReservationStatement(env.DB, orderKey)]);
```

The variables representing identity, approved margin and the actual order insert must come from the existing checkout. Look up `orderKey` in the authoritative booking table before retried inserts. Keep the input and quote in server-side state between a displayed offer and acceptance. Never expose secret keys, customer hashes, margin headroom or commission rates in the browser price response. With multiple patients, calculate one aggregate booking and one acquisition per verified payer. Split refunds against the actual merchandise and collection lines from source accounting.

### Delivery and recovery

```js
import {partnerClient} from './integrations/client.mjs';
import {outboxStatement, drainOutbox} from './integrations/outbox.mjs';
import {releaseExpired} from './integrations/reservations.mjs';

const data = {order: orderKey, kind: 'payment', reference: receiptLineId, amount: confirmedPaidPaise};
await env.DB.batch([saveActualReceipt, outboxStatement(env.DB, orderKey,
  'payment:' + receiptLineId, 'order_event', data)]);

const send = partnerClient({origin: env.PARTNER_ORIGIN, secret: env.BOOKING_SECRET});
const delivery = await drainOutbox(env.DB, send);
const recovery = await releaseExpired(env.DB, bridge);
// Report counts for retry, blocked and needsRetry to engineering.
```

Schedule both jobs, for example every minute. Use the same retry key and content after a transport failure. An immutable upstream event or accounting line ID is required. Events for one order retain source order. A blocked order leaves other orders free to process. Correct the source input or reconcile contradictory facts before resetting a blocked row to pending. Before manual replay, confirm the source order and transaction exist. Do not mint a new key to bypass a business conflict. Backfill only missing canonical facts and preserve references. Visit counts begin at installation.

## Aayug and WhatsApp

On an actual inbound message, after the existing provider webhook is verified, pass its text to `aayugBridge.readCode`. A link-generated message contains `BIOU REF CODE`. For a bare code a customer types into an explicit referral field, parse that field as a code and call signed `resolve`. Keep a valid code in the bot's existing server-side conversation/handoff. Carry it into the phone-bound storefront handoff together with channel `whatsapp`. Resolve again on booking. Ask once for clarification if conflicting codes exist. Bio U's normal booking and support flow continues if the customer gives no code.

```js
import {aayugBridge} from './integrations/aayug.mjs';
const bot = aayugBridge({origin: env.PARTNER_ORIGIN, secret: env.AAYUG_SECRET});
const code = await bot.readCode(inboundText);
if (code) await existingConversation.saveReferral(code);
if (confirmedBookingEnquiry) {
  await bot.confirmedEnquiry(opaqueCrmEnquiryId, existingConversation.referralCode);
}
```

Use a stable CRM enquiry ID and persist a reminder to retry failed deliveries with the same ID. Define an enquiry as an actual inbound request to arrange or discuss a booking. Opening WhatsApp, receiving a delivery receipt, or posting content does not meet that definition. The bot key can resolve a code and submit a lead. The booking service handles financial and fulfilment events. Use the existing tone and language settings in Aayug. Keep message content, phone numbers, test results and chat transcripts out of partner APIs.

## Wire contract

Send `POST /api/integration/booking` or `POST /api/integration/aayug` with content type `application/json`. Sign the exact UTF-8 body. The SDK computes the lowercase hexadecimal HMAC-SHA256 of `timestamp + "\\nPOST\\n" + requestPath + "\\n" + body`, with actual LF separators. Send integer Unix seconds in `x-biou-time` and the MAC in `x-biou-signature`. Allow five minutes' clock skew. Configure distinct secrets for the two callers.

| Operation | Required data | Result |
| --- | --- | --- |
| `resolve` | Placement code | Active flag and canonical code |
| `quote` | Customer pseudonym, historical flag, channel, opaque SKU/version, merchandise and collection paise, optional cap and referral inputs | Server decision, amount, discount, total and attribution |
| `book` | Exact priced intent plus order key and accepted total, discount and code | Immutable booking allocation or conflict |
| `release_reservation` | Stable uncommitted order key | Releases an unused reservation and prevents delayed re-creation |
| `lead` | Opaque enquiry ID, channel and optional placement or touch | Confirmed lead receipt |
| `order_event` | Order, event kind, provider reference and kind-specific amounts | Idempotent financial or fulfilment receipt |

Mutable operations require top-level `eventId`; replay of identical content returns its saved result. Reuse with different content returns 409. IDs accept letters, digits, hyphen, underscore, dot and colon, up to 100 characters. Use short namespaced opaque values. Code strings are case-insensitive. Handle a 422 validation or 409 business conflict explicitly, retry transport or 5xx errors, and alert on signature failures. Do not assume success on timeout.

| Event kind | Source and amount |
| --- | --- |
| `payment` | One verified full capture for the final amount. For split tenders, aggregate reconciled receipt lines in the source and emit a single stable capture when fully paid. A booking or sample collection is insufficient. |
| `collection` / `complete` | Confirmed physical collection and confirmed service fulfilment, respectively. Completion may precede payment, but must follow collection. |
| `refund` | Positive sum across `packageAmount` and `collectionAmount`, each in paise; caps enforced against the captured component. |
| `cost` | Positive `amount` in paise for one actual incurred line. Send a unique reference for lab and collection costs and prevent duplicate upstream posting. |
| `cancel` | Source cancellation before completion, following a refund of any money already captured. A full pre-service refund cancels the partner order automatically. |

A full refund followed by a separate lifecycle cancellation should be treated as the same outcome in the upstream adapter. Retain distinct provider references for distinct events and keep originals for reconciliation. See the [booking and bot adapters](../integrations/) and [integration tests](../tests/).

## In-person attendance

Staff can record an attended counter, camp or home collection in the operating workspace when a customer presents a creator code, Code 128 or referral QR. Enter the reference from the reception or collection register. Keep it opaque and re-use it for retries. One visit can be recorded before any order exists. Staff can still complete a subsequent booking with its normal checkout flow.

For a reception-system integration, persist the reference before sending and use the booking-scope adapter on the server.

```js
await checkoutBridge({origin,secret}).recordCheckin('CAMP-0087','MIRA-REEL','camp','barcode');
```

The signed operation is `checkin` with `{reference,code,setting,method}`. Supported settings are `counter`, `camp` and `home_collection`. Methods are `barcode`, `qr` or `typed`. A scanned referral landing URL is accepted as the code. Conflicting reuse returns 409. Replaying the original visit returns the recorded reference. An unknown or inactive placement rejects a new visit. Aayug and partner accounts cannot attest attendance. Programme reports expose the aggregate to the placement owner or named collaborator.
