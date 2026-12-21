-- groups module, package 07: the health record.
-- The content is never stored in plain text: one encrypted document per row (content, result, family_message), with
-- the group and round key and authenticated with its table, column and row (FieldEncryption). Nothing here can be
-- searched, sorted or exported by its content. Destroying the round key makes it unreadable for good.

-- The group's extra fields (at most 5, text or yes-no). Labels only, never health data. A field is never reused for
-- something else: removing one marks it, the answers given before keep pointing to it.
CREATE TABLE groups.health_form_field (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL REFERENCES groups.scout_group (id),
    label      text        NOT NULL CHECK (length(label) BETWEEN 1 AND 200),
    kind       text        NOT NULL CHECK (kind IN ('text', 'yes-no')),
    position   integer     NOT NULL CHECK (position BETWEEN 0 AND 4),
    created_at timestamptz NOT NULL,
    removed_at timestamptz
);
CREATE INDEX health_form_field_group ON groups.health_form_field (tenant_id, position) WHERE removed_at IS NULL;
ALTER TABLE groups.health_form_field ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.health_form_field FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.health_form_field
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Each submission of the family is a change request, reviewed by the section coordination. With it the family signs
-- that the data is correct: the declaration's version, language, wording and SHA-256 are the evidence.
CREATE TABLE groups.health_change_request (
    id                    uuid        PRIMARY KEY,
    tenant_id             uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id             uuid        NOT NULL,
    round_id              uuid        NOT NULL,
    status                text        NOT NULL CHECK (status IN ('submitted', 'approved', 'adjusted', 'rejected', 'withdrawn')),
    content               bytea       NOT NULL,
    result                bytea,
    family_message        bytea,
    account_id            uuid        NOT NULL,
    submitter_person_id   uuid        NOT NULL,
    capacity              text        NOT NULL CHECK (capacity IN ('guardian', 'holder', 'on-behalf')),
    declaration_version   text        NOT NULL CHECK (length(declaration_version) <= 40),
    declaration_language  text        NOT NULL,
    declaration_wording   text        NOT NULL CHECK (declaration_wording IN ('guardian', 'adult', 'on-behalf')),
    declaration_sha256    text        NOT NULL CHECK (declaration_sha256 ~ '^[0-9a-f]{64}$'),
    app_version           text        CHECK (length(app_version) <= 40),
    submitted_at          timestamptz NOT NULL,
    resolved_at           timestamptz,
    resolved_by           uuid,
    resolver_person_id    uuid,
    version               bigint      NOT NULL DEFAULT 0,
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    CHECK ((status = 'adjusted') = (result IS NOT NULL)),
    CHECK ((status IN ('submitted', 'withdrawn')) = (resolved_at IS NULL)),
    CHECK ((capacity = 'holder') = (submitter_person_id = member_id))
);
-- One open request per member: a new submission withdraws the previous one.
CREATE UNIQUE INDEX health_change_request_open ON groups.health_change_request (tenant_id, member_id)
    WHERE status = 'submitted';
CREATE INDEX health_change_request_inbox ON groups.health_change_request (tenant_id, status, submitted_at);
CREATE INDEX health_change_request_member ON groups.health_change_request (tenant_id, member_id, submitted_at DESC);
ALTER TABLE groups.health_change_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.health_change_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.health_change_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.health_change_request FROM ${app_role};

-- The approved versions. The current one has no valid_to; the previous ones are closed, never overwritten.
CREATE TABLE groups.health_record_version (
    id                 uuid        PRIMARY KEY,
    tenant_id          uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id          uuid        NOT NULL,
    round_id           uuid        NOT NULL,
    change_request_id  uuid        NOT NULL,
    content            bytea       NOT NULL,
    outcome            text        NOT NULL CHECK (outcome IN ('approved', 'adjusted')),
    reviewer_person_id uuid,
    reviewed_at        timestamptz NOT NULL,
    valid_from         timestamptz NOT NULL,
    valid_to           timestamptz,
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (change_request_id) REFERENCES groups.health_change_request (id),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX health_record_version_current ON groups.health_record_version (tenant_id, member_id)
    WHERE valid_to IS NULL;
ALTER TABLE groups.health_record_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.health_record_version FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.health_record_version
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.health_record_version FROM ${app_role};
