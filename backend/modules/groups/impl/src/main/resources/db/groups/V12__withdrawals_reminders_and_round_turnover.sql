-- groups module, package 10 (third part): withdrawals, reminders of the renewal and the turnover to the new round.

-- When the planned round became the open one (the module's task does it on its first day, in the group's time zone).
ALTER TABLE groups.round ADD COLUMN started_at timestamptz;

-- A membership of the new round given by a renewal never starts if the member is withdrawn before it: it keeps its
-- row with valid_to = valid_from (current at no moment) instead of being deleted.
ALTER TABLE groups.membership DROP CONSTRAINT membership_check;
ALTER TABLE groups.membership ADD CONSTRAINT membership_validity CHECK (valid_to IS NULL OR valid_to >= valid_from);
ALTER TABLE groups.membership ADD CONSTRAINT membership_tenant_id UNIQUE (tenant_id, id);
CREATE INDEX membership_person ON groups.membership (tenant_id, person_id);
CREATE INDEX membership_round ON groups.membership (tenant_id, round_id);

-- A member's withdrawal, handled by the secretary or the group coordination: one per membership ended, never changed
-- nor deleted. applied_at is when it took effect (the event was published); null while the last day has not passed.
-- No reason is kept: it is not needed and it could be sensitive.
CREATE TABLE groups.withdrawal (
    id                  uuid        PRIMARY KEY,
    tenant_id           uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id           uuid        NOT NULL,
    membership_id       uuid        NOT NULL,
    last_day            date        NOT NULL,
    effective_at        timestamptz NOT NULL,
    registered_by       uuid        NOT NULL,
    registrar_person_id uuid,
    registered_at       timestamptz NOT NULL,
    applied_at          timestamptz,
    UNIQUE (tenant_id, membership_id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, membership_id) REFERENCES groups.membership (tenant_id, id)
);
CREATE INDEX withdrawal_member ON groups.withdrawal (tenant_id, member_id);
CREATE INDEX withdrawal_due ON groups.withdrawal (tenant_id, effective_at) WHERE applied_at IS NULL;
ALTER TABLE groups.withdrawal ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.withdrawal FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.withdrawal
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON groups.withdrawal FROM ${app_role};
GRANT UPDATE (applied_at) ON groups.withdrawal TO ${app_role};

-- At most one reminder a day per account and round, as in the update periods (package 08).
CREATE TABLE groups.renewal_reminder (
    tenant_id   uuid        NOT NULL REFERENCES groups.scout_group (id),
    round_id    uuid        NOT NULL,
    account_id  uuid        NOT NULL,
    day         date        NOT NULL,
    sent_at     timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, round_id, account_id, day),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id)
);
ALTER TABLE groups.renewal_reminder ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.renewal_reminder FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.renewal_reminder
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON groups.renewal_reminder FROM ${app_role};
