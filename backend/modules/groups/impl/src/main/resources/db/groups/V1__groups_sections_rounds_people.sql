-- groups module, package 00: the minimum to seed the two groups and test isolation.
-- Packages 03 and 04 extend these tables with new migrations.
--
-- Every table with group data carries tenant_id, forced RLS and composite references
-- (tenant_id, id) so that a row never points to another group's row.

-- The group is the tenant. Group-less table (reviewed list).
CREATE TABLE groups.scout_group (
    id           uuid        PRIMARY KEY,
    name       text        NOT NULL,
    time_zone text        NOT NULL,
    province    text,
    created_at    timestamptz NOT NULL
);

-- Six predefined sections with a configurable name.
CREATE TABLE groups.section (
    id        uuid    PRIMARY KEY,
    tenant_id uuid    NOT NULL REFERENCES groups.scout_group (id),
    type      text    NOT NULL CHECK (type IN ('squirrels', 'beavers', 'cubs', 'troop', 'ventures', 'rovers')),
    name    text    NOT NULL,
    min_age  integer NOT NULL,
    max_age  integer NOT NULL,
    UNIQUE (tenant_id, type),
    UNIQUE (tenant_id, id),
    CHECK (min_age <= max_age)
);
ALTER TABLE groups.section ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.section FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.section
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE groups.round (
    id        uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES groups.scout_group (id),
    name    text NOT NULL,
    valid_from     date NOT NULL,
    valid_to     date NOT NULL,
    status    text NOT NULL CHECK (status IN ('pending_setup', 'open', 'closed')),
    UNIQUE (tenant_id, id),
    CHECK (valid_from < valid_to)
);
-- A single open round per group.
CREATE UNIQUE INDEX round_open ON groups.round (tenant_id) WHERE status = 'open';
ALTER TABLE groups.round ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.round FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.round
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Person record of the group (S1). Travels to the phone: carries version and deleted_at.
CREATE TABLE groups.person (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES groups.scout_group (id),
    name           text        NOT NULL,
    surnames        text        NOT NULL,
    birth_date date        NOT NULL,
    version          bigint      NOT NULL DEFAULT 1,
    created_at        timestamptz NOT NULL,
    updated_at   timestamptz NOT NULL,
    deleted_at       timestamptz,
    UNIQUE (tenant_id, id)
);
ALTER TABLE groups.person ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.person FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.person
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Membership of a section in a round. With validity: never overwritten.
CREATE TABLE groups.membership (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    person_id uuid        NOT NULL,
    section_id uuid        NOT NULL,
    round_id   uuid        NOT NULL,
    role        text        NOT NULL CHECK (role IN ('member', 'scouter')),
    valid_from      timestamptz NOT NULL,
    valid_to      timestamptz,
    FOREIGN KEY (tenant_id, person_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, section_id) REFERENCES groups.section (tenant_id, id),
    FOREIGN KEY (tenant_id, round_id) REFERENCES groups.round (tenant_id, id),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);
ALTER TABLE groups.membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.membership FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.membership
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Guardianship: who is guardian of whom. The specific rights are granted in permissions (OpenFGA); package
-- 03 adds their management.
CREATE TABLE groups.guardianship (
    id          uuid        PRIMARY KEY,
    tenant_id   uuid        NOT NULL,
    guardian_id    uuid        NOT NULL,
    member_id uuid        NOT NULL,
    valid_from       timestamptz NOT NULL,
    valid_to       timestamptz,
    FOREIGN KEY (tenant_id, guardian_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    CHECK (guardian_id <> member_id),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX guardianship_current ON groups.guardianship (tenant_id, guardian_id, member_id) WHERE valid_to IS NULL;
ALTER TABLE groups.guardianship ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.guardianship FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.guardianship
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Positions. In this phase they are loaded by the seed; managing them is out of scope.
CREATE TABLE groups.position (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    person_id uuid        NOT NULL,
    type       text        NOT NULL CHECK (type IN ('group-coordinator', 'secretary', 'treasurer',
                                                   'section-coordinator', 'scouter')),
    section_id uuid,
    valid_from      timestamptz NOT NULL,
    valid_to      timestamptz,
    FOREIGN KEY (tenant_id, person_id) REFERENCES groups.person (tenant_id, id),
    FOREIGN KEY (tenant_id, section_id) REFERENCES groups.section (tenant_id, id),
    CHECK ((type IN ('section-coordinator', 'scouter')) = (section_id IS NOT NULL)),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);
ALTER TABLE groups.position ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.position FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.position
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
