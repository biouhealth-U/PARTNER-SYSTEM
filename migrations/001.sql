CREATE TABLE partners (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, area TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('pending','active','paused','declined')), created INTEGER NOT NULL
);
CREATE TABLE memberships (email TEXT PRIMARY KEY COLLATE NOCASE, partner TEXT NOT NULL REFERENCES partners(id));
CREATE TABLE campaigns (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), name TEXT NOT NULL,
 model TEXT NOT NULL, fixed INTEGER NOT NULL, rate INTEGER NOT NULL, discount INTEGER NOT NULL,
 repeats INTEGER NOT NULL, evidence TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'active', created INTEGER NOT NULL, CHECK(end>start)
);
CREATE TABLE placements (
 code TEXT PRIMARY KEY COLLATE NOCASE, campaign TEXT NOT NULL REFERENCES campaigns(id), label TEXT NOT NULL,
 platform TEXT NOT NULL, format TEXT NOT NULL, handle TEXT NOT NULL, medium TEXT NOT NULL,
 assist TEXT REFERENCES partners(id), created INTEGER NOT NULL
);
CREATE TABLE visits (
 id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES placements(code), channel TEXT NOT NULL, visitor TEXT NOT NULL,
 first INTEGER NOT NULL, last INTEGER NOT NULL
);
CREATE INDEX visit_recent ON visits(code, visitor, last);
CREATE TABLE actions (
 visit TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE, channel TEXT NOT NULL, time INTEGER NOT NULL,
 PRIMARY KEY(visit,channel)
);
CREATE TABLE leads (id TEXT PRIMARY KEY, code TEXT REFERENCES placements(code), channel TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE orders (
 id TEXT PRIMARY KEY, person TEXT NOT NULL, code TEXT REFERENCES placements(code), origin TEXT REFERENCES placements(code),
 channel TEXT NOT NULL, mode TEXT NOT NULL, sku TEXT NOT NULL, catalog_version TEXT NOT NULL, amount INTEGER NOT NULL,
 collection INTEGER NOT NULL, discount INTEGER NOT NULL, rate INTEGER NOT NULL, repeat INTEGER NOT NULL,
 captured INTEGER NOT NULL DEFAULT 0, collected INTEGER, completed INTEGER, cancelled INTEGER,
 refund_package INTEGER NOT NULL DEFAULT 0, refund_collection INTEGER NOT NULL DEFAULT 0, cost INTEGER NOT NULL DEFAULT 0,
 review TEXT NOT NULL DEFAULT 'open', reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
);
CREATE INDEX order_person ON orders(person,created);
CREATE INDEX order_credit ON orders(code,created);
CREATE UNIQUE INDEX one_open_first ON orders(person) WHERE repeat=0 AND completed IS NULL AND cancelled IS NULL;
CREATE TABLE customers (person TEXT PRIMARY KEY, origin TEXT REFERENCES placements(code), first_completed INTEGER NOT NULL);
CREATE TABLE adjustments (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), campaign TEXT REFERENCES campaigns(id),
 order_id TEXT REFERENCES orders(id), amount INTEGER NOT NULL, due INTEGER NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX adjustment_partner ON adjustments(partner,due);
CREATE TABLE batches (
 id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), total INTEGER NOT NULL CHECK(total>0),
 status TEXT NOT NULL, prepared_by TEXT NOT NULL, confirmed_by TEXT, reference TEXT, note TEXT,
 created INTEGER NOT NULL, updated INTEGER NOT NULL
);
CREATE UNIQUE INDEX unique_transfer ON batches(reference) WHERE status='paid';
CREATE UNIQUE INDEX one_pending_batch ON batches(partner) WHERE status='prepared';
CREATE TABLE batch_items (
 batch TEXT NOT NULL REFERENCES batches(id), adjustment TEXT NOT NULL REFERENCES adjustments(id),
 PRIMARY KEY(batch,adjustment)
);
CREATE TABLE expenses (id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES campaigns(id), amount INTEGER NOT NULL, note TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE metrics (code TEXT NOT NULL REFERENCES placements(code), day TEXT NOT NULL, impressions INTEGER NOT NULL,
 reach INTEGER NOT NULL, source TEXT NOT NULL, PRIMARY KEY(code,day));
CREATE TABLE deliverables (campaign TEXT PRIMARY KEY REFERENCES campaigns(id), proof TEXT NOT NULL, actor TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE tickets (id TEXT PRIMARY KEY, partner TEXT NOT NULL REFERENCES partners(id), subject TEXT NOT NULL, response TEXT, created INTEGER NOT NULL);
CREATE TABLE audit (id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE receipts (event_id TEXT PRIMARY KEY, digest TEXT NOT NULL, result TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TRIGGER immutable_entries_update BEFORE UPDATE ON adjustments BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
CREATE TRIGGER immutable_entries_delete BEFORE DELETE ON adjustments BEGIN SELECT RAISE(ABORT,'immutable ledger'); END;
CREATE TRIGGER immutable_audit_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
CREATE TRIGGER immutable_audit_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
