-- groups module, package 05: document catalog, uploaded files, change requests and approved versions.
--
-- Documentation is never edited directly: the family sends a change request and someone with permission
-- approves, adjusts or rejects it. The state of a document (member x type x round) is computed, never stored.

-- Catalog of document types of each group. Changing a type does not alter what was already delivered: the
-- category and the reviewer are copied to each change request. A type in use is archived, not deleted.
CREATE TABLE groups.document_type (
    id                 uuid        PRIMARY KEY,
    tenant_id          uuid        NOT NULL REFERENCES groups.scout_group (id),
    key                text        CHECK (key ~ '^[a-z][a-z0-9-]{1,40}$'),
    name               text        NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    explanation        text        NOT NULL CHECK (length(explanation) BETWEEN 1 AND 1000),
    document_class     text        NOT NULL CHECK (document_class IN ('provide', 'form', 'read-and-sign')),
    category           text        NOT NULL CHECK (category IN ('medical', 'administrative')),
    -- Sections it applies to; null: every member of the group.
    section_ids        uuid[],
    reviewer           text        NOT NULL CHECK (reviewer IN ('section_coordinator', 'secretary', 'group_coordinator')),
    requires_signature boolean     NOT NULL DEFAULT false,
    validity           text        NOT NULL CHECK (validity IN ('round', 'expiry-date', 'permanent')),
    mandatory          boolean     NOT NULL,
    archived_at        timestamptz,
    created_at         timestamptz NOT NULL,
    updated_at         timestamptz NOT NULL,
    version            bigint      NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, key),
    -- The secretary never reviews medical documents.
    CHECK (category <> 'medical' OR reviewer <> 'secretary')
);
ALTER TABLE groups.document_type ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_type FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_type
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Uploaded file. The phone uploads with a signed URL to uploads/<id>; until the server checks the real type
-- and size (status stored) the file is not visible to anyone. The stored copy is always encrypted with the
-- group and round key (documents/<id>). The original name is cleaned and never used in the path.
CREATE TABLE groups.document_file (
    id                uuid        PRIMARY KEY,
    tenant_id         uuid        NOT NULL REFERENCES groups.scout_group (id),
    account_id        uuid        NOT NULL,
    member_id         uuid        NOT NULL,
    document_type_id  uuid        NOT NULL,
    round_id          uuid        NOT NULL,
    status            text        NOT NULL CHECK (status IN ('pending', 'stored', 'rejected', 'deleted')),
    declared_mime     text        NOT NULL,
    declared_size     bigint      NOT NULL CHECK (declared_size > 0),
    mime_type         text,
    size              bigint,
    name              text        NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    change_request_id uuid,
    created_at        timestamptz NOT NULL,
    stored_at         timestamptz,
    deleted_at        timestamptz,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, document_type_id) REFERENCES groups.document_type (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    CHECK (status <> 'stored' OR (mime_type IS NOT NULL AND size IS NOT NULL AND stored_at IS NOT NULL))
);
-- Uploads that never reach a change request are deleted after 24 hours.
CREATE INDEX document_file_unsent ON groups.document_file (tenant_id, created_at) WHERE change_request_id IS NULL AND status IN ('pending', 'stored', 'rejected');
ALTER TABLE groups.document_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_file FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_file
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Change request: state machine in a table (submitted -> approved | adjusted | rejected | withdrawn).
-- "adjusted" keeps what the family sent (submitted_*) and what remained (result_*). At most one open
-- request per document: sending another one withdraws the previous one in the same transaction.
CREATE TABLE groups.change_request (
    id                    uuid        PRIMARY KEY,
    tenant_id             uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id             uuid        NOT NULL,
    document_type_id      uuid        NOT NULL,
    round_id              uuid        NOT NULL,
    status                text        NOT NULL CHECK (status IN ('submitted', 'approved', 'adjusted', 'rejected', 'withdrawn')),
    category              text        NOT NULL CHECK (category IN ('medical', 'administrative')),
    reviewer              text        NOT NULL CHECK (reviewer IN ('section_coordinator', 'secretary', 'group_coordinator')),
    validity              text        NOT NULL CHECK (validity IN ('round', 'expiry-date', 'permanent')),
    account_id            uuid        NOT NULL,
    on_behalf_of          uuid,
    submitted_file_ids    uuid[]      NOT NULL CHECK (cardinality(submitted_file_ids) BETWEEN 1 AND 10),
    submitted_expires_on  date,
    result_file_ids       uuid[],
    result_expires_on     date,
    family_message        text,
    submitted_at          timestamptz NOT NULL,
    resolved_at           timestamptz,
    resolved_by           uuid,
    replaced_by           uuid,
    version               bigint      NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, document_type_id) REFERENCES groups.document_type (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    CHECK ((status = 'submitted') = (resolved_at IS NULL)),
    CHECK ((status IN ('approved', 'adjusted')) = (result_file_ids IS NOT NULL)),
    CHECK (status <> 'rejected' OR family_message IS NOT NULL)
);
CREATE UNIQUE INDEX change_request_one_open ON groups.change_request (tenant_id, member_id, document_type_id) WHERE status = 'submitted';
CREATE INDEX change_request_inbox ON groups.change_request (tenant_id, status, submitted_at);
ALTER TABLE groups.change_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.change_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.change_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Approved version of a document. Has validity: approving a new one closes the previous one (valid_to), it is
-- never overwritten. While a new delivery is under review, the approved version is still the current one.
CREATE TABLE groups.document_version (
    id                uuid        PRIMARY KEY,
    tenant_id         uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id         uuid        NOT NULL,
    document_type_id  uuid        NOT NULL,
    round_id          uuid        NOT NULL,
    change_request_id uuid        NOT NULL,
    category          text        NOT NULL CHECK (category IN ('medical', 'administrative')),
    reviewer          text        NOT NULL,
    validity          text        NOT NULL CHECK (validity IN ('round', 'expiry-date', 'permanent')),
    file_ids          uuid[]      NOT NULL,
    expires_on        date,
    valid_from        timestamptz NOT NULL,
    valid_to          timestamptz,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, change_request_id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, change_request_id) REFERENCES groups.change_request (tenant_id, id),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX document_version_current ON groups.document_version (tenant_id, member_id, document_type_id) WHERE valid_to IS NULL;
ALTER TABLE groups.document_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_version FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_version
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- "Request document" from the roster: the document appears to the family as requested in that round, even
-- if the type is optional. Idempotent by id.
CREATE TABLE groups.document_request (
    id               uuid        NOT NULL,
    tenant_id        uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id        uuid        NOT NULL,
    document_type_id uuid        NOT NULL,
    round_id         uuid        NOT NULL,
    account_id       uuid        NOT NULL,
    requested_at     timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, id, member_id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, document_type_id) REFERENCES groups.document_type (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id)
);
CREATE INDEX document_request_member ON groups.document_request (tenant_id, member_id, document_type_id, round_id);
ALTER TABLE groups.document_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
