-- groups module, package 10 (first part): planning the next round and opening its renewal. A reduced version of
-- step 6 of the "open a new round" wizard: dates, a cap per section, who stays in their section and "open renewal".
-- The families' renewal itself (state per member and round) comes with the second part.

-- A planned round is a round with status 'pending_setup'. It can be cancelled while its renewal is not open
-- ('cancelled' rounds do not count when checking that rounds do not overlap). The renewal deadline is a day in the
-- group's time zone, included.
ALTER TABLE groups.round DROP CONSTRAINT round_status_check;
ALTER TABLE groups.round ADD CONSTRAINT round_status_check
    CHECK (status IN ('pending_setup', 'open', 'closed', 'cancelled'));
ALTER TABLE groups.round
    ADD COLUMN renewal_deadline   date,
    ADD COLUMN renewal_opened_at  timestamptz,
    ADD COLUMN renewal_opened_by  uuid,
    ADD COLUMN renewal_opener_person_id uuid,
    ADD COLUMN created_by         uuid,
    ADD COLUMN created_at         timestamptz,
    ADD COLUMN version            bigint NOT NULL DEFAULT 1,
    ADD CONSTRAINT round_renewal_opened CHECK ((renewal_opened_at IS NULL) = (renewal_opened_by IS NULL)),
    ADD CONSTRAINT round_renewal_deadline CHECK (renewal_opened_at IS NULL OR renewal_deadline IS NOT NULL),
    ADD CONSTRAINT round_renewal_only_planned CHECK (renewal_opened_at IS NULL OR status <> 'cancelled');
-- A single renewal open at a time per group: that of its planned round.
CREATE UNIQUE INDEX round_renewal_open ON groups.round (tenant_id)
    WHERE status = 'pending_setup' AND renewal_opened_at IS NOT NULL;
REVOKE DELETE, TRUNCATE ON groups.round FROM ${app_role};

-- The cap of each section in a planned round (no value: no cap). One row per section of the group, created with the
-- round; the cap of the current round is still section.capacity (package 04).
CREATE TABLE groups.round_section (
    tenant_id   uuid    NOT NULL REFERENCES groups.scout_group (id),
    round_id    uuid    NOT NULL,
    section_id  uuid    NOT NULL,
    capacity    integer CHECK (capacity BETWEEN 0 AND 999),
    PRIMARY KEY (tenant_id, round_id, section_id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    FOREIGN KEY (tenant_id, section_id) REFERENCES groups.section (tenant_id, id)
);
ALTER TABLE groups.round_section ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.round_section FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.round_section
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.round_section FROM ${app_role};

-- "Stays this year": the group coordination keeps a member in their current section in that round instead of the
-- one their round age gives. One row per member and round; unmarking keeps the row with stays = false, so who
-- changed it last and when is kept.
CREATE TABLE groups.round_stay (
    tenant_id   uuid        NOT NULL REFERENCES groups.scout_group (id),
    round_id    uuid        NOT NULL,
    member_id   uuid        NOT NULL,
    stays       boolean     NOT NULL,
    set_by      uuid        NOT NULL,
    set_at      timestamptz NOT NULL,
    version     bigint      NOT NULL DEFAULT 1,
    PRIMARY KEY (tenant_id, round_id, member_id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id)
);
ALTER TABLE groups.round_stay ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.round_stay FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.round_stay
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.round_stay FROM ${app_role};
