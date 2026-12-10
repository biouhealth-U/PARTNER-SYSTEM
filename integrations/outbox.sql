-- Apply to the existing booking D1 database, separately from the partner database.
CREATE TABLE IF NOT EXISTS partner_outbox (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE, order_key TEXT NOT NULL, payload TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending',
 lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0, last_status INTEGER
);
CREATE INDEX IF NOT EXISTS partner_outbox_ready ON partner_outbox(status,retry_at,seq);
CREATE TABLE IF NOT EXISTS partner_checkout_intents (
 order_key TEXT PRIMARY KEY, payload TEXT NOT NULL, deadline INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','reserved','consumed','releasing','released'))
);
CREATE TRIGGER IF NOT EXISTS partner_intent_immutable BEFORE UPDATE OF payload ON partner_checkout_intents
 WHEN NEW.payload<>OLD.payload BEGIN SELECT RAISE(ABORT,'Checkout intent changed; use a new order reference'); END;
CREATE TABLE IF NOT EXISTS partner_committed_orders (order_key TEXT PRIMARY KEY);
CREATE TRIGGER IF NOT EXISTS partner_commit_guard BEFORE INSERT ON partner_committed_orders
 WHEN NOT EXISTS(SELECT 1 FROM partner_checkout_intents WHERE order_key=NEW.order_key AND state='reserved')
 BEGIN SELECT RAISE(ABORT,'Checkout reservation unavailable'); END;
CREATE TRIGGER IF NOT EXISTS partner_mark_committed AFTER INSERT ON partner_committed_orders
 BEGIN UPDATE partner_checkout_intents SET state='consumed' WHERE order_key=NEW.order_key; END;
CREATE INDEX IF NOT EXISTS partner_checkout_expiry ON partner_checkout_intents(state,deadline);
