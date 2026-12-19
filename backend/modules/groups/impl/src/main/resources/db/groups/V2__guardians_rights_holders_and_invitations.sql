-- groups module, package 03: guardians with their rights, adult holders and invitations.
-- Whatever has validity (rights, holdership) carries valid_from/valid_to and is never overwritten: each change closes the
-- current row and opens another, which keeps the history (who, when, before, after and reason).

-- The birth date is mandatory for a member, not for a guardian registered by hand.
ALTER TABLE groups.person ALTER COLUMN birth_date DROP NOT NULL;

ALTER TABLE groups.guardianship ADD COLUMN relationship text;
ALTER TABLE groups.guardianship ADD COLUMN contact_order integer CHECK (contact_order > 0);
ALTER TABLE groups.guardianship ADD CONSTRAINT guardianship_tenant_id UNIQUE (tenant_id, id);

-- A guardian's rights over a member. origin: signup (when the guardianship is created), coordinator (per custody)
-- or holder (the adult member, who decides from then on).
CREATE TABLE groups.guardian_rights (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
    guardianship_id       uuid        NOT NULL,
    rights        text[]      NOT NULL CHECK (rights <@ ARRAY['view', 'documents', 'sign', 'pay', 'notices', 'pickup']),
    origin          text        NOT NULL CHECK (origin IN ('signup', 'coordinator', 'holder')),
    reason          text,
    actor_account_id uuid,
    valid_from           timestamptz NOT NULL,
    valid_to           timestamptz,
    FOREIGN KEY (tenant_id, guardianship_id) REFERENCES groups.guardianship (tenant_id, id),
    CHECK (valid_to IS NULL OR valid_to >= valid_from),
    CHECK (origin = 'signup' OR actor_account_id IS NOT NULL),
    CHECK (origin <> 'coordinator' OR reason IS NOT NULL)
);
CREATE UNIQUE INDEX guardian_rights_current ON groups.guardian_rights (tenant_id, guardianship_id) WHERE valid_to IS NULL;
ALTER TABLE groups.guardian_rights ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.guardian_rights FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.guardian_rights
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- An account is holder of its own member record from turning 18 and accepting its invitation.
CREATE TABLE groups.holdership (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    person_id uuid        NOT NULL,
    account_id  uuid        NOT NULL,
    valid_from      timestamptz NOT NULL,
    valid_to      timestamptz,
    FOREIGN KEY (tenant_id, person_id) REFERENCES groups.person (tenant_id, id),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX holdership_current ON groups.holdership (tenant_id, person_id) WHERE valid_to IS NULL;
ALTER TABLE groups.holdership ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.holdership FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.holdership
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Single-use invitation to a guardian (type guardian) or to an adult member (type holder).
CREATE TABLE groups.invitation (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
    person_id      uuid        NOT NULL,
    type            text        NOT NULL CHECK (type IN ('guardian', 'holder')),
    email          text        NOT NULL CHECK (email = lower(email)),
    status          text        NOT NULL CHECK (status IN ('submitted', 'accepted', 'expired', 'cancelled', 'rejected')),
    created_at       timestamptz NOT NULL,
    expires_at       timestamptz NOT NULL,
    decided_at     timestamptz,
    account_id       uuid,
    actor_account_id uuid        NOT NULL,
    FOREIGN KEY (tenant_id, person_id) REFERENCES groups.person (tenant_id, id),
    CHECK (expires_at > created_at),
    CHECK ((status = 'accepted') = (account_id IS NOT NULL))
);
CREATE UNIQUE INDEX invitation_pending ON groups.invitation (tenant_id, person_id) WHERE status = 'submitted';
CREATE INDEX invitation_email ON groups.invitation (email) WHERE status = 'submitted';
ALTER TABLE groups.invitation ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.invitation FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.invitation
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Invitation inbox (S33): so an account finds its own before being in the group, by the SHA-256
-- hash of its verified email (taken from the token, never from the request), or by the id it received in the link.
-- No RLS and in the list of group-less tables: only ids and the hash, neither email nor names. Everything else is read
-- inside the invitation's group, with RLS.
CREATE TABLE groups.invitation_inbox (
    invitation_id uuid  PRIMARY KEY,
    tenant_id     uuid  NOT NULL,
    email_sha256 bytea NOT NULL CHECK (length(email_sha256) = 32)
);
CREATE INDEX invitation_inbox_email ON groups.invitation_inbox (email_sha256);

-- Members who have already turned 18 and whose event was published: only once per person.
CREATE TABLE groups.coming_of_age (
    tenant_id    uuid        NOT NULL,
    person_id   uuid        NOT NULL,
    reached_at timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, person_id),
    FOREIGN KEY (tenant_id, person_id) REFERENCES groups.person (tenant_id, id)
);
ALTER TABLE groups.coming_of_age ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.coming_of_age FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.coming_of_age
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
