-- Package 15: the price of an activity can be paid in parts, each one with its day. Without them it is paid at once.
ALTER TABLE activities.activity ADD COLUMN instalment_dates date[] NOT NULL DEFAULT '{}';
ALTER TABLE activities.activity ADD COLUMN instalment_cents integer[] NOT NULL DEFAULT '{}';
ALTER TABLE activities.activity ADD CONSTRAINT activity_instalments
    CHECK (cardinality(instalment_dates) = cardinality(instalment_cents) AND cardinality(instalment_dates) <> 1);
