CREATE TABLE opens (code TEXT NOT NULL REFERENCES placements(code), channel TEXT NOT NULL, day_start INTEGER NOT NULL,
 views INTEGER NOT NULL, PRIMARY KEY(code,channel,day_start));
