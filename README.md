# Bio U Partner System

A shared partner portal and attribution service for Bio U's Nagpur programme. A creator, social collaborator, gym, society or other partner can promote multiple placements. Each placement has a short link, QR, printable Code 128 and checkout code. Bio U can follow those placements through confirmed enquiries, bookings, paid completions, refunds and campaign contribution.

Staff can also record confirmed attendance at a counter, camp or home collection with a scanned asset or typed code, including visits without a subsequent booking.

## Hosted Partner Desk

[Open the published ChatGPT Site](https://bio-u-partners-studio-v1.baba8yaga.chatgpt.site/) and choose **Operating workspace** to sign in. The public dashboard uses fictional programme data. The complete hosted implementation is in [chatgpt-site](chatgpt-site/). Its [cutover guide](chatgpt-site/desk/docs/SITES-CUTOVER.md) covers roles, storefront and Aayug integration, attendance, and staging reconciliation. Run `npm --prefix chatgpt-site test` for the hosted tests.

Choose one operating ledger for both upstream systems. This repository also contains the standalone Node / Render service. The hosted source mirrors ChatGPT Sites version 4, commit `8a85504a870ed7b6be17a91f802a04403df52cb1`.

## Start here

| Reader | Document |
| --- | --- |
| Founder, operations and finance | [Business requirements](docs/BUSINESS_REQUIREMENTS.md) · [Editable Word document](docs/Bio-U-Partner-BRD.docx) |
| Mohit / implementing engineer | [Implementation and launch runbook](docs/MOHIT_HANDOFF.md) |
| Storefront, WhatsApp and booking developers | [Integration contracts and examples](docs/INTEGRATIONS.md) |
| Operator accepting a release | [End-to-end acceptance checklist](docs/ACCEPTANCE.md) |

## Run locally

Use Node 24.12 or later in the 24.x line.

```sh
npm ci
npm test
npm run dev
```

Open [the local partner desk](http://127.0.0.1:4300/portal) and [the example referral](http://127.0.0.1:4300/r/DEMOREEL). The local runner uses fictional data and loopback binding. Restart with `DEMO_ROLE=partner npm run dev` or `DEMO_ROLE=finance npm run dev` for the other workspaces. Its outbound destinations are placeholders. The production entry point requires verified Cloudflare Access identity and explicit configuration.

## Release contents

| Directory | Responsibility |
| --- | --- |
| `src/`, `public/` | Public promotion pages and artwork, authenticated operations and partner portals, accounting and signed integration API |
| `migrations/` | Ordered partner SQLite migrations, applied transactionally at startup |
| `integrations/` | Server-side checkout and Aayug clients, storefront D1 reservation and event-delivery adapters |
| `scripts/`, `tests/` | Local sample, online backup and pseudonym expiry, executable acceptance coverage |
| `render.yaml`, `.env.example` | Single-instance persistent service and production configuration template |

The repository contains implementation source and synthetic examples. Provision staging, connect the active versions of the storefront and Aayug and run the acceptance checklist before sharing a live campaign. QR encoder attribution is in [the bundled license](public/vendor/QR-LICENSE.txt).
