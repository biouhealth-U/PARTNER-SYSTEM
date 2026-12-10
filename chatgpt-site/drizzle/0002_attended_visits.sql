CREATE TABLE checkins (
  reference TEXT PRIMARY KEY,
  code TEXT NOT NULL REFERENCES placements(code),
  setting TEXT NOT NULL CHECK(setting IN ('counter','camp','home_collection')),
  method TEXT NOT NULL CHECK(method IN ('barcode','typed','qr')),
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX checkins_by_time ON checkins(created,code);
