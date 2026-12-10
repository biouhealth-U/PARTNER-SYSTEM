DROP INDEX one_open_first;
ALTER TABLE orders ADD COLUMN reserves_first INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX one_first_offer ON orders(person) WHERE reserves_first=1;
