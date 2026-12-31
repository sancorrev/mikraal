-- Package 15: what families can order, or not (a hoodie, the uniform). The group opens a form with items, prices and sizes, and
-- whoever orders something owes one payment for all of it.
CREATE TABLE treasury.order_form (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    round_id               uuid        NOT NULL,
    title                  text        NOT NULL,
    description            text,
    all_sections           boolean     NOT NULL,
    section_ids            uuid[]      NOT NULL,
    order_by               date        NOT NULL,
    pay_by                 date        NOT NULL,
    status                 text        NOT NULL CHECK (status IN ('active', 'closed')),
    version                bigint      NOT NULL DEFAULT 1,
    created_by_account_id  uuid        NOT NULL,
    created_at             timestamptz NOT NULL,
    updated_at             timestamptz NOT NULL,
    closed_by_account_id   uuid,
    closed_at              timestamptz,
    UNIQUE (tenant_id, id),
    CHECK (pay_by >= order_by),
    CHECK (all_sections = (cardinality(section_ids) = 0)),
    CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);
ALTER TABLE treasury.order_form ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.order_form FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.order_form
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.order_form FROM ${app_role};

-- Its items. One that is no longer offered stays: somebody may have ordered it. Without sizes, there is only one.
CREATE TABLE treasury.order_form_item (
    id           uuid    NOT NULL,
    tenant_id    uuid    NOT NULL,
    form_id      uuid    NOT NULL,
    position     integer NOT NULL,
    name         text    NOT NULL,
    price_cents  integer NOT NULL CHECK (price_cents > 0),
    sizes        text[]  NOT NULL,
    offered      boolean NOT NULL DEFAULT true,
    PRIMARY KEY (form_id, id),
    FOREIGN KEY (tenant_id, form_id) REFERENCES treasury.order_form (tenant_id, id)
);
ALTER TABLE treasury.order_form_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.order_form_item FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.order_form_item
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.order_form_item FROM ${app_role};

-- What was ordered for a member, one at most of each form. Its payment points at it.
CREATE TABLE treasury.member_order (
    id                       uuid        PRIMARY KEY,
    tenant_id                uuid        NOT NULL,
    form_id                  uuid        NOT NULL,
    member_id                uuid        NOT NULL,
    status                   text        NOT NULL CHECK (status IN ('placed', 'delivered', 'cancelled')),
    total_cents              integer     NOT NULL CHECK (total_cents > 0),
    version                  bigint      NOT NULL DEFAULT 1,
    placed_by_account_id     uuid        NOT NULL,
    placed_at                timestamptz NOT NULL,
    updated_at               timestamptz NOT NULL,
    delivered_by_account_id  uuid,
    delivered_at             timestamptz,
    cancelled_by             text        CHECK (cancelled_by IN ('family', 'kraal', 'system')),
    cancelled_by_account_id  uuid,
    cancelled_at             timestamptz,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, form_id) REFERENCES treasury.order_form (tenant_id, id),
    CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE UNIQUE INDEX member_order_one ON treasury.member_order (form_id, member_id) WHERE status <> 'cancelled';
CREATE INDEX member_order_member ON treasury.member_order (tenant_id, member_id);
ALTER TABLE treasury.member_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.member_order FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.member_order
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON treasury.member_order FROM ${app_role};

-- The name and price are those of the day it was ordered. They are written again when the family changes its order.
CREATE TABLE treasury.member_order_line (
    tenant_id    uuid    NOT NULL,
    order_id     uuid    NOT NULL,
    position     integer NOT NULL,
    item_id      uuid    NOT NULL,
    name         text    NOT NULL,
    size         text    NOT NULL,
    quantity     integer NOT NULL CHECK (quantity > 0),
    price_cents  integer NOT NULL CHECK (price_cents > 0),
    PRIMARY KEY (order_id, item_id, size),
    FOREIGN KEY (tenant_id, order_id) REFERENCES treasury.member_order (tenant_id, id)
);
ALTER TABLE treasury.member_order_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.member_order_line FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.member_order_line
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, TRUNCATE ON treasury.member_order_line FROM ${app_role};

ALTER TABLE treasury.payment ADD COLUMN order_id uuid;
ALTER TABLE treasury.payment ADD FOREIGN KEY (tenant_id, order_id) REFERENCES treasury.member_order (tenant_id, id);
ALTER TABLE treasury.payment DROP CONSTRAINT payment_kind_check;
ALTER TABLE treasury.payment ADD CONSTRAINT payment_kind_check CHECK (kind IN ('fee', 'activity', 'individual', 'order'));
ALTER TABLE treasury.payment ADD CHECK ((kind = 'order') = (order_id IS NOT NULL));
CREATE UNIQUE INDEX payment_order ON treasury.payment (order_id) WHERE order_id IS NOT NULL;

ALTER TABLE treasury.payment DROP CONSTRAINT payment_over_reason_check;
ALTER TABLE treasury.payment ADD CONSTRAINT payment_over_reason_check CHECK (over_reason IN ('signup-cancelled', 'activity-cancelled',
    'activity-free', 'member-withdrawn', 'order-cancelled'));
ALTER TABLE treasury.refund DROP CONSTRAINT refund_reason_check;
ALTER TABLE treasury.refund ADD CONSTRAINT refund_reason_check CHECK (reason IN ('signup-cancelled', 'activity-cancelled', 'activity-free',
    'member-withdrawn', 'order-cancelled'));
ALTER TABLE treasury.payment_transition DROP CONSTRAINT payment_transition_reason_check;
ALTER TABLE treasury.payment_transition ADD CONSTRAINT payment_transition_reason_check CHECK (reason IN ('signup-cancelled', 'activity-cancelled',
    'activity-free', 'member-withdrawn', 'fee-closed', 'instalments-changed', 'order-cancelled'));
