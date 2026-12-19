-- Account, unique across the whole platform (S1). Group-less table: identifiers only. Contact details and the
-- acceptance of terms come with package 02.
CREATE TABLE access.account (
    id          uuid        PRIMARY KEY,
    idp_subject  text        NOT NULL UNIQUE,
    created_at   timestamptz NOT NULL,
    deleted_at  timestamptz
);

-- Account-person link: the person is a group's record (S1). It carries tenant_id, but it is read before
-- knowing the group (to offer the contexts), so a policy on app.account_id protects it too.
CREATE TABLE access.account_person (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    account_id  uuid        NOT NULL REFERENCES access.account (id),
    person_id uuid        NOT NULL,
    valid_from      timestamptz NOT NULL,
    valid_to      timestamptz,
    CONSTRAINT validity CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX account_person_current ON access.account_person (tenant_id, person_id) WHERE valid_to IS NULL;
CREATE INDEX account_person_account ON access.account_person (account_id);

ALTER TABLE access.account_person ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.account_person FORCE ROW LEVEL SECURITY;
-- The account sees its own links in any group; inside a group, that group's links are visible.
-- Writing, only inside the active group.
CREATE POLICY per_account_or_group ON access.account_person
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Server-side session by sid (S2): the active group comes from here, never from a request parameter.
-- Read before the group is set: a policy on app.account_id protects it.
CREATE TABLE access.session (
    sid          text        PRIMARY KEY,
    account_id    uuid        NOT NULL REFERENCES access.account (id),
    tenant_id    uuid,
    created_at    timestamptz NOT NULL,
    changed_at  timestamptz NOT NULL,
    closed_at   timestamptz
);
CREATE INDEX session_account ON access.session (account_id);

ALTER TABLE access.session ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.session FORCE ROW LEVEL SECURITY;
CREATE POLICY per_account ON access.session
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
    WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
