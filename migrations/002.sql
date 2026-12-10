ALTER TABLE customers ADD COLUMN first_order TEXT REFERENCES orders(id);
CREATE TABLE provider_facts (kind TEXT NOT NULL, reference TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id),
 digest TEXT NOT NULL, PRIMARY KEY(kind,reference));
