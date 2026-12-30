-- treasury module, package 13: the group's bank account, what each member has to pay, the proofs the families send, the
-- receipts, the fees with their instalments and the plans of whoever comes in. mikraal never touches the money.

-- The bank account the families transfer to. Never overwritten: changing it closes the previous one, so that a family can be
-- told that it changed.
CREATE TABLE treasury.group_account (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    holder                 text        NOT NULL,
    iban                   text        NOT NULL,
    created_by_account_id  uuid,
    valid_from             timestamptz NOT NULL,
    valid_to               timestamptz,
    UNIQUE (tenant_id, id),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX group_account_current ON treasury.group_account (tenant_id) WHERE valid_to IS NULL;
ALTER TABLE treasury.group_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.group_account FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.group_account
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.group_account FROM ${app_role};

-- Who has already seen that the account changed, so that it is highlighted only until then.
CREATE TABLE treasury.group_account_acknowledgement (
    tenant_id         uuid        NOT NULL,
    group_account_id  uuid        NOT NULL,
    account_id        uuid        NOT NULL,
    acknowledged_at   timestamptz NOT NULL,
    PRIMARY KEY (group_account_id, account_id),
    FOREIGN KEY (tenant_id, group_account_id) REFERENCES treasury.group_account (tenant_id, id)
);
ALTER TABLE treasury.group_account_acknowledgement ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.group_account_acknowledgement FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.group_account_acknowledgement
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.group_account_acknowledgement FROM ${app_role};

-- What the group takes off for siblings, as a percentage, for each one of them. Never overwritten.
CREATE TABLE treasury.sibling_discount (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    two_percent            integer     NOT NULL CHECK (two_percent BETWEEN 0 AND 90),
    three_or_more_percent  integer     NOT NULL CHECK (three_or_more_percent BETWEEN 0 AND 90),
    created_by_account_id  uuid,
    valid_from             timestamptz NOT NULL,
    valid_to               timestamptz,
    CHECK (three_or_more_percent >= two_percent),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX sibling_discount_current ON treasury.sibling_discount (tenant_id) WHERE valid_to IS NULL;
ALTER TABLE treasury.sibling_discount ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.sibling_discount FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.sibling_discount
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.sibling_discount FROM ${app_role};

-- A payment set up for many: it applies to the members of its sections, also to those who come later, during a round.
CREATE TABLE treasury.fee (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    round_id               uuid        NOT NULL,
    title                  text        NOT NULL,
    amount_cents           integer     NOT NULL CHECK (amount_cents > 0),
    all_sections           boolean     NOT NULL,
    section_ids            uuid[]      NOT NULL,
    sibling_discount       boolean     NOT NULL,
    status                 text        NOT NULL CHECK (status IN ('active', 'closed')),
    created_by_account_id  uuid,
    created_at             timestamptz NOT NULL,
    closed_at              timestamptz,
    UNIQUE (tenant_id, id),
    CHECK (all_sections = (cardinality(section_ids) = 0)),
    CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);
CREATE INDEX fee_round ON treasury.fee (tenant_id, round_id);
ALTER TABLE treasury.fee ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.fee FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.fee
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.fee FROM ${app_role};

-- When each part of a fee is due. How much it is follows from the total: the parts always add up to it.
CREATE TABLE treasury.fee_instalment (
    tenant_id  uuid    NOT NULL,
    fee_id     uuid    NOT NULL,
    position   integer NOT NULL CHECK (position > 0),
    due_date   date    NOT NULL,
    PRIMARY KEY (fee_id, position),
    FOREIGN KEY (tenant_id, fee_id) REFERENCES treasury.fee (tenant_id, id)
);
ALTER TABLE treasury.fee_instalment ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.fee_instalment FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.fee_instalment
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON treasury.fee_instalment FROM ${app_role};

-- What is proposed to a new member. The family sees nothing of it until the treasury confirms it: its payments are created then.
CREATE TABLE treasury.payment_plan (
    id                       uuid        PRIMARY KEY,
    tenant_id                uuid        NOT NULL,
    member_id                uuid        NOT NULL,
    round_id                 uuid        NOT NULL,
    status                   text        NOT NULL CHECK (status IN ('proposed', 'confirmed', 'cancelled')),
    adjustment_reason        text,
    version                  bigint      NOT NULL DEFAULT 1,
    created_at               timestamptz NOT NULL,
    updated_at               timestamptz NOT NULL,
    confirmed_by_account_id  uuid,
    confirmed_at             timestamptz,
    UNIQUE (tenant_id, id),
    CHECK ((status = 'confirmed') = (confirmed_at IS NOT NULL))
);
CREATE UNIQUE INDEX payment_plan_proposed ON treasury.payment_plan (tenant_id, member_id) WHERE status = 'proposed';
ALTER TABLE treasury.payment_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment_plan FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment_plan
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.payment_plan FROM ${app_role};

-- Each instalment proposed. amount_cents is what will be asked for; 0 leaves it out.
CREATE TABLE treasury.payment_plan_line (
    id               uuid    PRIMARY KEY,
    tenant_id        uuid    NOT NULL,
    plan_id          uuid    NOT NULL,
    fee_id           uuid    NOT NULL,
    fee_position     integer NOT NULL,
    due_date         date    NOT NULL,
    base_cents       integer NOT NULL CHECK (base_cents >= 0),
    discount_cents   integer NOT NULL CHECK (discount_cents >= 0),
    amount_cents     integer NOT NULL CHECK (amount_cents >= 0),
    adjusted         boolean NOT NULL DEFAULT false,
    UNIQUE (plan_id, fee_id, fee_position),
    FOREIGN KEY (tenant_id, plan_id) REFERENCES treasury.payment_plan (tenant_id, id),
    FOREIGN KEY (fee_id, fee_position) REFERENCES treasury.fee_instalment (fee_id, position)
);
ALTER TABLE treasury.payment_plan_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment_plan_line FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment_plan_line
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.payment_plan_line FROM ${app_role};

-- What a member has to pay. Its reference never changes: it is what the family writes in the transfer. source_id is what it
-- comes from (the signup, or nothing for one created by hand); a fee's instalment has fee_id and fee_position. over_reason: what
-- it was for ended while its proof waited; it is cancelled if the proof is rejected, and to be refunded if it is accepted.
CREATE TABLE treasury.payment (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    member_id              uuid        NOT NULL,
    round_id               uuid        NOT NULL,
    kind                   text        NOT NULL CHECK (kind IN ('fee', 'activity', 'individual')),
    fee_id                 uuid,
    fee_position           integer,
    source_id              uuid,
    activity_id            uuid,
    title                  text        NOT NULL,
    base_cents             integer     NOT NULL CHECK (base_cents >= 0),
    discount_cents         integer     NOT NULL CHECK (discount_cents >= 0),
    amount_cents           integer     NOT NULL CHECK (amount_cents > 0),
    adjusted               boolean     NOT NULL DEFAULT false,
    adjustment_reason      text,
    due_date               date        NOT NULL,
    reference              text        NOT NULL,
    method                 text        NOT NULL CHECK (method IN ('transfer')),
    status                 text        NOT NULL CHECK (status IN ('pending', 'in-review', 'paid', 'rejected', 'cancelled')),
    verified_cents         integer     CHECK (verified_cents > 0),
    paid_at                timestamptz,
    over_reason            text        CHECK (over_reason IN ('signup-cancelled', 'activity-cancelled', 'activity-free', 'member-withdrawn')),
    overdue_told_at        timestamptz,
    created_by_account_id  uuid,
    created_at             timestamptz NOT NULL,
    updated_at             timestamptz NOT NULL,
    version                bigint      NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, reference),
    FOREIGN KEY (tenant_id, fee_id) REFERENCES treasury.fee (tenant_id, id),
    CHECK ((kind = 'fee') = (fee_id IS NOT NULL)),
    CHECK ((fee_id IS NULL) = (fee_position IS NULL)),
    CHECK ((kind = 'activity') = (source_id IS NOT NULL)),
    CHECK ((source_id IS NULL) = (activity_id IS NULL)),
    CHECK ((status = 'paid') = (paid_at IS NOT NULL)),
    CHECK ((status = 'paid') = (verified_cents IS NOT NULL))
);
CREATE UNIQUE INDEX payment_fee ON treasury.payment (tenant_id, member_id, fee_id, fee_position) WHERE fee_id IS NOT NULL;
CREATE UNIQUE INDEX payment_source ON treasury.payment (tenant_id, source_id) WHERE source_id IS NOT NULL AND status <> 'cancelled';
CREATE INDEX payment_member ON treasury.payment (tenant_id, member_id);
CREATE INDEX payment_status ON treasury.payment (tenant_id, status, due_date);
ALTER TABLE treasury.payment ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.payment FROM ${app_role};

-- Every step of a payment, who took it and in what capacity. Only added to.
CREATE TABLE treasury.payment_transition (
    id                uuid        PRIMARY KEY,
    tenant_id         uuid        NOT NULL,
    payment_id        uuid        NOT NULL,
    from_status       text,
    to_status         text        NOT NULL,
    actor             text        NOT NULL CHECK (actor IN ('family', 'kraal', 'system')),
    actor_account_id  uuid,
    reason            text        CHECK (reason IN ('signup-cancelled', 'activity-cancelled', 'activity-free', 'member-withdrawn',
                                                    'fee-closed')),
    occurred_at       timestamptz NOT NULL,
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id),
    CHECK ((actor = 'system') = (actor_account_id IS NULL))
);
CREATE INDEX payment_transition_payment ON treasury.payment_transition (tenant_id, payment_id);
ALTER TABLE treasury.payment_transition ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.payment_transition FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.payment_transition
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON treasury.payment_transition FROM ${app_role};

-- What the family sends to prove the transfer. The file is encrypted in the storage; here there is only what it is. One that is
-- sent waits for the treasury; of each payment there is at most one waiting.
CREATE TABLE treasury.proof (
    id                      uuid        PRIMARY KEY,
    tenant_id               uuid        NOT NULL,
    payment_id              uuid        NOT NULL,
    account_id              uuid        NOT NULL,
    person_id               uuid        NOT NULL,
    status                  text        NOT NULL CHECK (status IN ('pending', 'refused', 'sent', 'accepted', 'rejected', 'deleted')),
    declared_mime           text        NOT NULL,
    declared_size           bigint      NOT NULL CHECK (declared_size > 0),
    name                    text        NOT NULL,
    mime_type               text,
    size                    bigint,
    created_at              timestamptz NOT NULL,
    sent_at                 timestamptz,
    reviewed_by_account_id  uuid,
    reviewed_at             timestamptz,
    family_message          text,
    deleted_at              timestamptz,
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id),
    CHECK ((status IN ('sent', 'accepted', 'rejected')) = (sent_at IS NOT NULL)),
    CHECK ((status IN ('accepted', 'rejected')) = (reviewed_at IS NOT NULL)),
    CHECK ((status = 'rejected') = (family_message IS NOT NULL))
);
CREATE UNIQUE INDEX proof_waiting ON treasury.proof (payment_id) WHERE status = 'sent';
CREATE INDEX proof_payment ON treasury.proof (tenant_id, payment_id);
CREATE INDEX proof_unsent ON treasury.proof (tenant_id, created_at) WHERE status = 'pending';
ALTER TABLE treasury.proof ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.proof FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.proof
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.proof FROM ${app_role};

-- The last receipt of each year. Its row is locked until the receipt is written, so no number is repeated or skipped.
CREATE TABLE treasury.receipt_counter (
    tenant_id    uuid    NOT NULL,
    year         integer NOT NULL,
    last_number  integer NOT NULL CHECK (last_number > 0),
    PRIMARY KEY (tenant_id, year)
);
ALTER TABLE treasury.receipt_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.receipt_counter FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.receipt_counter
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.receipt_counter FROM ${app_role};

-- The receipt of a payment. What it says is kept as it was that day, encrypted; the PDF is made from it when it is asked for.
CREATE TABLE treasury.receipt (
    id          uuid        PRIMARY KEY,
    tenant_id   uuid        NOT NULL,
    payment_id  uuid        NOT NULL UNIQUE,
    year        integer     NOT NULL,
    number      integer     NOT NULL,
    content     bytea       NOT NULL,
    issued_at   timestamptz NOT NULL,
    UNIQUE (tenant_id, year, number),
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id)
);
ALTER TABLE treasury.receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.receipt FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.receipt
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON treasury.receipt FROM ${app_role};

-- A payment already made of something that is no longer going to happen. The treasury decides and writes down what it did: the
-- payment stays as it is.
CREATE TABLE treasury.refund (
    payment_id             uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    reason                 text        NOT NULL CHECK (reason IN ('signup-cancelled', 'activity-cancelled', 'activity-free', 'member-withdrawn')),
    outcome                text        CHECK (outcome IN ('refunded', 'not-refunded')),
    due_since              timestamptz NOT NULL,
    settled_at             timestamptz,
    settled_by_account_id  uuid,
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id),
    CHECK ((outcome IS NULL) = (settled_at IS NULL))
);
CREATE INDEX refund_due ON treasury.refund (tenant_id) WHERE outcome IS NULL;
ALTER TABLE treasury.refund ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.refund FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.refund
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.refund FROM ${app_role};
