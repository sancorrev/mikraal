-- groups module, package 10 (second part): the families' renewal. One row per member and round, created when the
-- family (or the holder) saves its first step: "pending" is the absence of a row. Two guardians starting at once make
-- the same row (primary key and insert ... on conflict do nothing). Never any health data: the health step keeps only
-- unchanged/changed and the id of the change sent.
CREATE TABLE groups.renewal (
    tenant_id          uuid        NOT NULL REFERENCES groups.scout_group (id),
    round_id           uuid        NOT NULL,
    member_id          uuid        NOT NULL,
    status             text        NOT NULL CHECK (status IN ('in_progress', 'completed', 'not_continuing')),
    decision           text        CHECK (decision IN ('continues', 'not-continuing')),
    current_step       text        NOT NULL CHECK (current_step IN ('decision', 'data', 'health', 'documents', 'consents', 'summary')),
    -- Per step: answer, change request, account, person, capacity (guardian, holder, on-behalf) and when.
    steps              jsonb       NOT NULL DEFAULT '{}'::jsonb,
    -- The section of the new round, frozen when the renewal is completed.
    target_section_id  uuid,
    version            bigint      NOT NULL DEFAULT 0,
    started_by         uuid        NOT NULL,
    started_at         timestamptz NOT NULL,
    updated_at         timestamptz NOT NULL,
    decided_at         timestamptz,
    completed_by       uuid,
    completer_person_id uuid,
    completer_capacity text        CHECK (completer_capacity IN ('guardian', 'holder', 'on-behalf')),
    completed_at       timestamptz,
    PRIMARY KEY (tenant_id, round_id, member_id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, target_section_id) REFERENCES groups.section (tenant_id, id),
    CONSTRAINT renewal_completed CHECK ((status = 'completed') = (completed_at IS NOT NULL)),
    CONSTRAINT renewal_completed_fields CHECK (completed_at IS NULL
        OR (completed_by IS NOT NULL AND target_section_id IS NOT NULL AND decision = 'continues')),
    CONSTRAINT renewal_not_continuing CHECK (status <> 'not_continuing' OR decision = 'not-continuing')
);
CREATE INDEX renewal_round_status ON groups.renewal (tenant_id, round_id, status);
ALTER TABLE groups.renewal ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.renewal FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.renewal
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.renewal FROM ${app_role};
