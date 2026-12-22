-- groups module, package 08: the member's data change by request, reviewed by the secretary.

-- The data that change by request: address, own phone and school (only if the group asks for it). Name, surnames and
-- birth date were already in the person. Not health data: not encrypted, like the rest of the person.
ALTER TABLE groups.person
    ADD COLUMN address_line text CHECK (length(address_line) BETWEEN 1 AND 200),
    ADD COLUMN postal_code  text CHECK (postal_code ~ '^[0-9]{5}$'),
    ADD COLUMN municipality text CHECK (length(municipality) BETWEEN 1 AND 100),
    ADD COLUMN province     text CHECK (length(province) BETWEEN 1 AND 100),
    ADD COLUMN phone        text CHECK (phone ~ '^[+0-9 ()-]{3,40}$'),
    ADD COLUMN school       text CHECK (length(school) BETWEEN 1 AND 150),
    ADD CONSTRAINT person_address_whole CHECK (
        (address_line IS NULL) = (postal_code IS NULL) AND (address_line IS NULL) = (municipality IS NULL)
        AND (province IS NULL OR address_line IS NOT NULL));

-- Whether the group asks the families for the school. Off by default: the minimum data.
ALTER TABLE groups.scout_group ADD COLUMN ask_school boolean NOT NULL DEFAULT false;

-- Data change request: the state machine of package 05 (submitted -> approved | adjusted | rejected | withdrawn).
-- Only the fields that change, with the value the family had in front (before) and the new one (proposed). The
-- decision is per field: a part approved is "adjusted". "current_at_resolution" keeps what the record had when it
-- was decided, so the three values stay visible afterwards. At most one open request per member: a new one
-- withdraws the previous one in the same transaction.
CREATE TABLE groups.member_data_change_request (
    id                    uuid        PRIMARY KEY,
    tenant_id             uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id             uuid        NOT NULL,
    status                text        NOT NULL CHECK (status IN ('submitted', 'approved', 'adjusted', 'rejected', 'withdrawn')),
    fields                text[]      NOT NULL CHECK (cardinality(fields) BETWEEN 1 AND 6
                                          AND fields <@ ARRAY['name', 'surnames', 'birthDate', 'address', 'phone', 'school']),
    before                jsonb       NOT NULL,
    proposed              jsonb       NOT NULL,
    decisions             jsonb,
    current_at_resolution jsonb,
    account_id            uuid        NOT NULL,
    submitter_person_id   uuid        NOT NULL,
    capacity              text        NOT NULL CHECK (capacity IN ('guardian', 'holder')),
    submitted_at          timestamptz NOT NULL,
    resolved_at           timestamptz,
    resolved_by           uuid,
    resolver_person_id    uuid,
    version               bigint      NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    CHECK ((status IN ('submitted', 'withdrawn')) = (resolved_at IS NULL)),
    CHECK ((status IN ('approved', 'adjusted', 'rejected')) = (decisions IS NOT NULL))
);
CREATE UNIQUE INDEX member_data_change_request_one_open ON groups.member_data_change_request (tenant_id, member_id)
    WHERE status = 'submitted';
CREATE INDEX member_data_change_request_member ON groups.member_data_change_request (tenant_id, member_id, submitted_at);
ALTER TABLE groups.member_data_change_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.member_data_change_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.member_data_change_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.member_data_change_request FROM ${app_role};
