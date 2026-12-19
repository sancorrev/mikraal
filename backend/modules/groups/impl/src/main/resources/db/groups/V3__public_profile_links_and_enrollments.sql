-- groups module, package 04: finding a group, applying and deciding.
--
-- "Finding is not entering": the public profile is a separate projection with only the public fields, and
-- applications live in the group with RLS. The only group-less things are indexes with identifiers (S41, S42).

-- Group settings. verified is set by mikraal (by hand with the pilots), never by the group itself.
ALTER TABLE groups.scout_group
    ADD COLUMN town     text,
    ADD COLUMN verified    boolean NOT NULL DEFAULT false,
    ADD COLUMN visibility   text    NOT NULL DEFAULT 'link_only' CHECK (visibility IN ('link_only', 'searchable')),
    ADD COLUMN enrollment_open boolean NOT NULL DEFAULT false;

-- Capacity per section (no value: no capacity). It can be exceeded with explicit confirmation.
ALTER TABLE groups.section ADD COLUMN capacity integer CHECK (capacity >= 0);

-- Public projection: what anyone with a verified email sees. No RLS (reviewed list). No
-- addresses, schedules, scouters, number of members, places or activities. The module rebuilds it in the same
-- transaction that changes the settings, the sections or the round.
CREATE TABLE groups.public_profile (
    group_id       uuid        PRIMARY KEY REFERENCES groups.scout_group (id),
    name         text        NOT NULL,
    town      text        NOT NULL,
    search_text text        NOT NULL,
    verified     boolean     NOT NULL,
    searchable       boolean     NOT NULL,
    enrollment_open  boolean     NOT NULL,
    round_name   text,
    round_start   date,
    sections      jsonb       NOT NULL,
    updated_at timestamptz NOT NULL
);
CREATE INDEX public_profile_search ON groups.public_profile (search_text) WHERE searchable;

-- Group link (and QR). The code is random (128 bits); renewing it revokes the previous one. No RLS: it is
-- resolved before knowing the group.
CREATE TABLE groups.group_link (
    code      text        PRIMARY KEY CHECK (length(code) BETWEEN 16 AND 64),
    group_id    uuid        NOT NULL REFERENCES groups.scout_group (id),
    created_at   timestamptz NOT NULL,
    revoked_at timestamptz
);
CREATE UNIQUE INDEX group_link_current ON groups.group_link (group_id) WHERE revoked_at IS NULL;

-- Enrollment application: state machine in a table (draft → submitted → admitted; waitlisted,
-- rejected, withdrawn). The family fills in the data; the internal note belongs to the kraal only.
CREATE TABLE groups.enrollment_application (
    id                  uuid        PRIMARY KEY,
    tenant_id           uuid        NOT NULL REFERENCES groups.scout_group (id),
    account_id           uuid        NOT NULL,
    applicant_email  text        NOT NULL,
    for_whom                text        NOT NULL CHECK (for_whom IN ('child', 'self')),
    status              text        NOT NULL CHECK (status IN ('draft', 'submitted', 'waitlisted', 'admitted', 'rejected', 'withdrawn')),
    round_id            uuid,
    name              text,
    surnames           text,
    birth_date    date,
    siblings            text,
    section_id          uuid,
    guardians             jsonb       NOT NULL DEFAULT '[]',
    emergency_contact jsonb,
    member_email     text,
    family_message     text,
    internal_note        text,
    member_id         uuid,
    created_at           timestamptz NOT NULL,
    submitted_at          timestamptz,
    waitlisted_since     timestamptz,
    decided_at         timestamptz,
    decided_by        uuid,
    version             bigint      NOT NULL DEFAULT 1,
    updated_at      timestamptz NOT NULL,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    FOREIGN KEY (tenant_id, section_id) REFERENCES groups.section (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    CHECK ((status = 'admitted') = (member_id IS NOT NULL)),
    CHECK (status = 'draft' OR submitted_at IS NOT NULL),
    CHECK (status NOT IN ('admitted', 'rejected', 'withdrawn') OR decided_at IS NOT NULL)
);
CREATE INDEX enrollment_application_inbox ON groups.enrollment_application (tenant_id, status, submitted_at);
CREATE INDEX enrollment_application_duplicates ON groups.enrollment_application (tenant_id, lower(name), birth_date);
ALTER TABLE groups.enrollment_application ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.enrollment_application FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.enrollment_application
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Index of each account's applications, in any group: the family does not belong to the group yet and the
-- server has to know where each one is (S41). Identifiers only. No RLS (reviewed list).
CREATE TABLE groups.application_inbox (
    application_id uuid        PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    account_id    uuid        NOT NULL,
    open      boolean     NOT NULL,
    created_at    timestamptz NOT NULL
);
CREATE INDEX application_inbox_account ON groups.application_inbox (account_id, created_at);

-- "I'm already in this group". discarded: from a blocked account; not shown to the secretary.
CREATE TABLE groups.link_request (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES groups.scout_group (id),
    account_id        uuid        NOT NULL,
    name           text        NOT NULL,
    surnames        text        NOT NULL,
    birth_date date        NOT NULL,
    discarded       boolean     NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL,
    handled_at      timestamptz,
    handled_by     uuid,
    UNIQUE (tenant_id, id)
);
ALTER TABLE groups.link_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.link_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.link_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- For the daily limit of link requests per account, in any group. Identifiers only.
CREATE TABLE groups.link_request_inbox (
    request_id uuid        PRIMARY KEY,
    account_id   uuid        NOT NULL,
    created_at   timestamptz NOT NULL
);
CREATE INDEX link_request_inbox_account ON groups.link_request_inbox (account_id, created_at);

-- "Block this account" (group coordinator).
CREATE TABLE groups.account_block (
    tenant_id       uuid        NOT NULL REFERENCES groups.scout_group (id),
    account_id       uuid        NOT NULL,
    valid_from           timestamptz NOT NULL,
    actor_account_id uuid        NOT NULL,
    PRIMARY KEY (tenant_id, account_id)
);
ALTER TABLE groups.account_block ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.account_block FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.account_block
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
