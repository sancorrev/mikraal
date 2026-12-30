-- activities module, package 12 (second part): who is signed up for each activity, its waiting list and the places offered.

-- A signup of a member for an activity. While it is live there is one per member and activity; once it is over, another can
-- be made. An accepted one has its signature, which is evidence kept by the groups module (signature_id) for a version of the
-- activity's authorization: if that version no longer counts, it has to be signed again, without losing the place.
CREATE TABLE activities.activity_signup (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL,
    activity_id            uuid        NOT NULL,
    member_id              uuid        NOT NULL,
    status                 text        NOT NULL CHECK (status IN ('accepted', 'waiting', 'place-offered', 'authorization-pending',
                                                                  'cancelled', 'expired', 'declined')),
    origin                 text        NOT NULL CHECK (origin IN ('family', 'kraal')),
    signature_id           uuid,
    authorization_version  integer     CHECK (authorization_version > 0),
    offered_until          timestamptz,
    created_at             timestamptz NOT NULL,
    updated_at             timestamptz NOT NULL,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, activity_id) REFERENCES activities.activity (tenant_id, id),
    CHECK ((signature_id IS NULL) = (authorization_version IS NULL)),
    CHECK (status <> 'accepted' OR signature_id IS NOT NULL),
    CHECK ((status = 'place-offered') = (offered_until IS NOT NULL))
);
CREATE UNIQUE INDEX activity_signup_live ON activities.activity_signup (activity_id, member_id)
    WHERE status IN ('accepted', 'waiting', 'place-offered', 'authorization-pending');
CREATE INDEX activity_signup_activity ON activities.activity_signup (tenant_id, activity_id);
CREATE INDEX activity_signup_member ON activities.activity_signup (tenant_id, member_id);
CREATE INDEX activity_signup_offers ON activities.activity_signup (tenant_id, offered_until) WHERE status = 'place-offered';
ALTER TABLE activities.activity_signup ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.activity_signup FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.activity_signup
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.activity_signup FROM ${app_role};

-- Every step of a signup, who took it and in what capacity. Only added to.
CREATE TABLE activities.activity_signup_transition (
    id                uuid        PRIMARY KEY,
    tenant_id         uuid        NOT NULL,
    signup_id         uuid        NOT NULL,
    from_status       text,
    to_status         text        NOT NULL,
    actor             text        NOT NULL CHECK (actor IN ('family', 'kraal', 'system')),
    actor_account_id  uuid,
    reason            text        CHECK (reason IN ('activity-cancelled', 'member-withdrawn')),
    occurred_at       timestamptz NOT NULL,
    FOREIGN KEY (tenant_id, signup_id) REFERENCES activities.activity_signup (tenant_id, id),
    CHECK ((actor = 'system') = (actor_account_id IS NULL))
);
CREATE INDEX activity_signup_transition_signup ON activities.activity_signup_transition (tenant_id, signup_id);
ALTER TABLE activities.activity_signup_transition ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.activity_signup_transition FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.activity_signup_transition
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON activities.activity_signup_transition FROM ${app_role};
