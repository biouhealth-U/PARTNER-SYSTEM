CREATE TABLE partners (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, area TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('pending','active','paused','declined')), created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE memberships (email TEXT PRIMARY KEY COLLATE NOCASE, partner TEXT NOT NULL REFERENCES partners(id));
--> statement-breakpoint
CREATE TABLE campaigns (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), name TEXT NOT NULL,
 model TEXT NOT NULL, fixed INTEGER NOT NULL, rate INTEGER NOT NULL, discount INTEGER NOT NULL,
 repeats INTEGER NOT NULL, evidence TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'active', created INTEGER NOT NULL, CHECK(end>start)
);
--> statement-breakpoint
CREATE TABLE placements (
 code TEXT PRIMARY KEY COLLATE NOCASE, campaign TEXT NOT NULL REFERENCES campaigns(id), label TEXT NOT NULL,
 platform TEXT NOT NULL, format TEXT NOT NULL, handle TEXT NOT NULL, medium TEXT NOT NULL,
 assist TEXT REFERENCES partners(id), created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE visits (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES placements(code), channel TEXT NOT NULL, visitor TEXT NOT NULL,
 first INTEGER NOT NULL, last INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE actions (
 visit TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE, channel TEXT NOT NULL, time INTEGER NOT NULL,
 PRIMARY KEY(visit,channel)
);
--> statement-breakpoint
CREATE TABLE leads (id TEXT PRIMARY KEY, code TEXT REFERENCES placements(code), channel TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE orders (
 id TEXT PRIMARY KEY, person TEXT NOT NULL, code TEXT REFERENCES placements(code), origin TEXT REFERENCES placements(code),
 channel TEXT NOT NULL, mode TEXT NOT NULL, sku TEXT NOT NULL, catalog_version TEXT NOT NULL, amount INTEGER NOT NULL,
 collection INTEGER NOT NULL, discount INTEGER NOT NULL, rate INTEGER NOT NULL, repeat INTEGER NOT NULL,
 captured INTEGER NOT NULL DEFAULT 0, collected INTEGER, completed INTEGER, cancelled INTEGER,
 refund_package INTEGER NOT NULL DEFAULT 0, refund_collection INTEGER NOT NULL DEFAULT 0, cost INTEGER NOT NULL DEFAULT 0,
 review TEXT NOT NULL DEFAULT 'open', reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
, prior_known INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, reserves_first INTEGER NOT NULL DEFAULT 0, incentive_budget INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE customers (person TEXT PRIMARY KEY, origin TEXT REFERENCES placements(code), first_completed INTEGER NOT NULL, first_order TEXT REFERENCES orders(id));
--> statement-breakpoint
CREATE TABLE adjustments (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), campaign TEXT REFERENCES campaigns(id),
 order_id TEXT REFERENCES orders(id), amount INTEGER NOT NULL, due INTEGER NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE batches (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), total INTEGER NOT NULL CHECK(total>0),
 status TEXT NOT NULL, prepared_by TEXT NOT NULL, confirmed_by TEXT, reference TEXT, note TEXT,
 created INTEGER NOT NULL, updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE batch_items (
 batch TEXT NOT NULL REFERENCES batches(id), adjustment TEXT NOT NULL REFERENCES adjustments(id),
 PRIMARY KEY(batch,adjustment)
);
--> statement-breakpoint
CREATE TABLE expenses (id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES campaigns(id), amount INTEGER NOT NULL, note TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE metrics (code TEXT NOT NULL REFERENCES placements(code), day TEXT NOT NULL, impressions INTEGER NOT NULL,
 reach INTEGER NOT NULL, source TEXT NOT NULL, PRIMARY KEY(code,day));
--> statement-breakpoint
CREATE TABLE deliverables (campaign TEXT PRIMARY KEY REFERENCES campaigns(id), proof TEXT NOT NULL, actor TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE tickets (id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), subject TEXT NOT NULL, response TEXT, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE audit (id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE receipts (event_id TEXT PRIMARY KEY, digest TEXT NOT NULL, result TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE provider_facts (kind TEXT NOT NULL, reference TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id),
 digest TEXT NOT NULL, PRIMARY KEY(kind,reference));
--> statement-breakpoint
CREATE TABLE opens (code TEXT NOT NULL REFERENCES placements(code), channel TEXT NOT NULL, day_start INTEGER NOT NULL,
 views INTEGER NOT NULL, PRIMARY KEY(code,channel,day_start));
--> statement-breakpoint
CREATE TABLE voided_intents (order_id TEXT PRIMARY KEY, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX visit_recent ON visits(code, visitor, last);
--> statement-breakpoint
CREATE INDEX order_person ON orders(person,created);
--> statement-breakpoint
CREATE INDEX order_credit ON orders(code,created);
--> statement-breakpoint
CREATE INDEX adjustment_partner ON adjustments(partner,due);
--> statement-breakpoint
CREATE UNIQUE INDEX unique_transfer ON batches(reference) WHERE status='paid';
--> statement-breakpoint
CREATE UNIQUE INDEX one_pending_batch ON batches(partner) WHERE status='prepared';
--> statement-breakpoint
CREATE UNIQUE INDEX one_first_offer ON orders(person) WHERE reserves_first=1;
--> statement-breakpoint
CREATE UNIQUE INDEX agreement_once ON campaigns(partner,evidence) WHERE model IN ('fixed','performance');
--> statement-breakpoint
CREATE TRIGGER immutable_entries_update BEFORE UPDATE ON adjustments BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_entries_delete BEFORE DELETE ON adjustments BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_audit_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_audit_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
--> statement-breakpoint
CREATE TABLE desk_revisions (revision INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE desk_staff (email TEXT PRIMARY KEY COLLATE NOCASE, level TEXT NOT NULL CHECK(level IN ('operations','finance')));
--> statement-breakpoint
CREATE TABLE desk_identities (site_user TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE);
--> statement-breakpoint
CREATE INDEX visits_expirable ON visits(first) WHERE visitor<>'';
