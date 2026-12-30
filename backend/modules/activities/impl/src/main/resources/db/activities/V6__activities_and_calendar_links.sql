-- activities module, package 12 (first part): the group's activities and the link a family keeps its calendar with.

-- An activity. Its dates and times are by the group's clock. Families see it once it is published, a council never.
-- signups: whether it takes them; then it has a price (0 if it is free), a waiting list and an authorization, whose texts
-- and signatures are the groups module's (authorization_*: the version read now and the lowest one that still counts).
CREATE TABLE activities.activity (
    id                         uuid        PRIMARY KEY,
    tenant_id                  uuid        NOT NULL,
    type                       text        NOT NULL CHECK (type IN ('meeting', 'outing', 'camp', 'general', 'council')),
    status                     text        NOT NULL CHECK (status IN ('draft', 'published', 'cancelled')),
    version                    bigint      NOT NULL DEFAULT 1,
    title                      text        NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    description                text        CHECK (length(description) BETWEEN 1 AND 4000),
    what_to_bring              text        CHECK (length(what_to_bring) BETWEEN 1 AND 2000),
    all_sections               boolean     NOT NULL,
    section_ids                uuid[]      NOT NULL DEFAULT '{}',
    start_date                 date        NOT NULL,
    start_time                 time,
    end_date                   date        NOT NULL,
    end_time                   time,
    place                      text        CHECK (length(place) BETWEEN 1 AND 200),
    signups                    boolean     NOT NULL,
    signup_until               date,
    price_cents                integer     CHECK (price_cents BETWEEN 0 AND 1000000),
    places                     integer     CHECK (places BETWEEN 1 AND 1000),
    waitlist                   text        CHECK (waitlist IN ('arrival', 'coordination')),
    offer_hours                integer     CHECK (offer_hours BETWEEN 12 AND 168),
    authorization_details      text        CHECK (length(authorization_details) BETWEEN 1 AND 2000),
    authorization_text_id      uuid,
    authorization_version      integer     CHECK (authorization_version > 0),
    authorization_min_version  integer     CHECK (authorization_min_version BETWEEN 1 AND authorization_version),
    author_account_id          uuid        NOT NULL,
    author_person_id           uuid,
    created_at                 timestamptz NOT NULL,
    updated_at                 timestamptz NOT NULL,
    published_at               timestamptz,
    cancelled_at               timestamptz,
    deleted_at                 timestamptz,
    UNIQUE (tenant_id, id),
    CHECK (all_sections = (cardinality(section_ids) = 0)),
    CHECK (end_date >= start_date),
    CHECK (end_time IS NULL OR start_time IS NOT NULL),
    CHECK (end_time IS NULL OR end_date > start_date OR end_time > start_time),
    CHECK (type <> 'council' OR NOT signups),
    CHECK (signups = (price_cents IS NOT NULL) AND signups = (waitlist IS NOT NULL) AND signups = (offer_hours IS NOT NULL)),
    CHECK (signups OR (signup_until IS NULL AND places IS NULL AND authorization_details IS NULL AND authorization_text_id IS NULL)),
    CHECK (NOT signups OR place IS NOT NULL),
    CHECK (signup_until IS NULL OR signup_until <= start_date),
    CHECK ((authorization_text_id IS NULL) = (authorization_version IS NULL)
        AND (authorization_text_id IS NULL) = (authorization_min_version IS NULL)),
    CHECK (status <> 'published' OR published_at IS NOT NULL),
    CHECK (status <> 'published' OR signups = (authorization_text_id IS NOT NULL)),
    CHECK (status <> 'draft' OR published_at IS NULL),
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX activity_days ON activities.activity (tenant_id, start_date);
ALTER TABLE activities.activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.activity FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.activity
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.activity FROM ${app_role};

-- The link to an account's calendar in a group. Whoever opens it has no session, so it is what says the account and the
-- group: no RLS. Only the SHA-256 of its token is kept. One per account and group: another one takes the place of the
-- previous one, and revoking it deletes it.
CREATE TABLE activities.calendar_link (
    token_sha256  text        PRIMARY KEY CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
    tenant_id     uuid        NOT NULL,
    account_id    uuid        NOT NULL,
    created_at    timestamptz NOT NULL,
    UNIQUE (tenant_id, account_id)
);
REVOKE TRUNCATE ON activities.calendar_link FROM ${app_role};
