-- Package 17: what the treasury marks as paid without a proof (cash, or because it saw it in the bank), and what it spends or
-- gets besides what the families pay.

-- One for each receipt. Those marked at once share their batch, which is the id the client gave.
CREATE TABLE treasury.payment_by_hand (
    id                      uuid        PRIMARY KEY,
    tenant_id               uuid        NOT NULL,
    batch_id                uuid        NOT NULL,
    payment_id              uuid        NOT NULL,
    method                  text        NOT NULL CHECK (method IN ('transfer', 'cash', 'other')),
    received_on             date        NOT NULL,
    note                    text,
    recorded_by_account_id  uuid        NOT NULL,
    recorded_by_person_id   uuid,
    recorded_at             timestamptz NOT NULL,
    undone_by_account_id    uuid,
    undone_at               timestamptz,
    undone_reason           text,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id),
    CHECK ((undone_at IS NULL) = (undone_reason IS NULL)),
    CHECK ((undone_at IS NULL) = (undone_by_account_id IS NULL))
);
CREATE INDEX payment_by_hand_batch ON treasury.payment_by_hand (tenant_id, batch_id);
ALTER TABLE treasury.payment_by_hand ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment_by_hand FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment_by_hand
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.payment_by_hand FROM ${app_role};

-- Every payment it pays, also the one that carries the receipt.
CREATE TABLE treasury.payment_by_hand_pays (
    tenant_id   uuid NOT NULL,
    by_hand_id  uuid NOT NULL,
    payment_id  uuid NOT NULL,
    PRIMARY KEY (by_hand_id, payment_id),
    FOREIGN KEY (tenant_id, by_hand_id) REFERENCES treasury.payment_by_hand (tenant_id, id),
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id)
);
CREATE INDEX payment_by_hand_pays_payment ON treasury.payment_by_hand_pays (payment_id);
ALTER TABLE treasury.payment_by_hand_pays ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment_by_hand_pays FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment_by_hand_pays
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON treasury.payment_by_hand_pays FROM ${app_role};

-- A receipt is never changed: it is void if what it is of was undone. So a payment can have more than one, but only one for each
-- time it was marked by hand and one for its proof.
ALTER TABLE treasury.receipt ADD COLUMN by_hand_id uuid;
ALTER TABLE treasury.receipt ADD FOREIGN KEY (tenant_id, by_hand_id) REFERENCES treasury.payment_by_hand (tenant_id, id);
ALTER TABLE treasury.receipt DROP CONSTRAINT receipt_payment_id_key;
CREATE UNIQUE INDEX receipt_once ON treasury.receipt (payment_id, by_hand_id) NULLS NOT DISTINCT;

-- An expense, or an income that is not a payment of a family. The source is the fee, the activity or the order form it is of.
CREATE TABLE treasury.movement (
    id                      uuid        PRIMARY KEY,
    tenant_id               uuid        NOT NULL,
    round_id                uuid        NOT NULL,
    kind                    text        NOT NULL CHECK (kind IN ('expense', 'income')),
    concept                 text        NOT NULL,
    amount_cents            integer     NOT NULL CHECK (amount_cents > 0),
    occurred_on             date        NOT NULL,
    source_id               uuid,
    recorded_by_account_id  uuid        NOT NULL,
    recorded_at             timestamptz NOT NULL,
    voided_by_account_id    uuid,
    voided_at               timestamptz,
    void_reason             text,
    CHECK ((voided_at IS NULL) = (void_reason IS NULL)),
    CHECK ((voided_at IS NULL) = (voided_by_account_id IS NULL))
);
CREATE INDEX movement_round ON treasury.movement (tenant_id, round_id);
ALTER TABLE treasury.movement ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.movement FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.movement
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.movement FROM ${app_role};
