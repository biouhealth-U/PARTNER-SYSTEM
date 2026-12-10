ALTER TABLE orders ADD COLUMN incentive_budget INTEGER NOT NULL DEFAULT 0;
CREATE TABLE voided_intents (order_id TEXT PRIMARY KEY, created INTEGER NOT NULL);
CREATE UNIQUE INDEX agreement_once ON campaigns(partner,evidence) WHERE model IN ('fixed','performance');
