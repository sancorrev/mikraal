-- groups module, package 08 (second part): update periods. The group asks the families, all or those of some
-- sections, to review their data before a day; "everything stays the same" is a complete answer.

-- Update period. sections empty = every section. The deadline is a day in the group's time zone, included: the
-- period is open while that day has not passed and nobody closed it. Which members it touches is computed when
-- asked (current memberships in those sections), so a family that joins during the period is asked too.
CREATE TABLE groups.update_period (
    id                uuid        PRIMARY KEY,
    tenant_id         uuid        NOT NULL REFERENCES groups.scout_group (id),
    section_ids       uuid[]      NOT NULL DEFAULT '{}' CHECK (cardinality(section_ids) <= 20),
    deadline          date        NOT NULL,
    message           text        NOT NULL CHECK (length(message) BETWEEN 1 AND 1000),
    opened_by         uuid        NOT NULL,
    opener_person_id  uuid,
    opened_at         timestamptz NOT NULL,
    closed_at         timestamptz,
    closed_by         uuid,
    version           bigint      NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, id),
    CHECK ((closed_at IS NULL) = (closed_by IS NULL))
);
CREATE INDEX update_period_opened ON groups.update_period (tenant_id, opened_at);
ALTER TABLE groups.update_period ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.update_period FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.update_period
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.update_period FROM ${app_role};

-- The answer for a member in a period: one per member, whoever answers first (guardian or holder). Four blocks, each
-- 'unchanged' or 'changed'; the changes themselves go through their own path. submission_id is the id of the
-- request that answered (several members at once): a retry with the same id returns the same answers.
CREATE TABLE groups.update_confirmation (
    tenant_id            uuid        NOT NULL REFERENCES groups.scout_group (id),
    period_id            uuid        NOT NULL,
    member_id            uuid        NOT NULL,
    submission_id        uuid        NOT NULL,
    blocks               jsonb       NOT NULL CHECK (
                             jsonb_typeof(blocks) = 'object'
                             AND blocks ?& ARRAY['data', 'guardians', 'documents', 'health']
                             AND blocks - ARRAY['data', 'guardians', 'documents', 'health'] = '{}'::jsonb
                             AND blocks->>'data' IN ('unchanged', 'changed')
                             AND blocks->>'guardians' IN ('unchanged', 'changed')
                             AND blocks->>'documents' IN ('unchanged', 'changed')
                             AND blocks->>'health' IN ('unchanged', 'changed')),
    account_id           uuid        NOT NULL,
    confirmer_person_id  uuid        NOT NULL,
    capacity             text        NOT NULL CHECK (capacity IN ('guardian', 'holder')),
    confirmed_at         timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, period_id, member_id),
    FOREIGN KEY (tenant_id, period_id) REFERENCES groups.update_period (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id)
);
CREATE INDEX update_confirmation_submission ON groups.update_confirmation (tenant_id, submission_id);
ALTER TABLE groups.update_confirmation ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.update_confirmation FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.update_confirmation
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON groups.update_confirmation FROM ${app_role};

-- Reminders sent: at most one a day (in the group's time zone) per account and period.
CREATE TABLE groups.update_reminder (
    tenant_id   uuid        NOT NULL REFERENCES groups.scout_group (id),
    period_id   uuid        NOT NULL,
    account_id  uuid        NOT NULL,
    day         date        NOT NULL,
    sent_at     timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, period_id, account_id, day),
    FOREIGN KEY (tenant_id, period_id) REFERENCES groups.update_period (tenant_id, id)
);
ALTER TABLE groups.update_reminder ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.update_reminder FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.update_reminder
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON groups.update_reminder FROM ${app_role};
