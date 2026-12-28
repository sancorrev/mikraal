-- activities module, package 11 (third part): the board (announcements, attachments, who read and confirmed) and the
-- mailbox the group's email leaves from.

-- An announcement of the group. Written by a person: only read in the app. Families see it while it is published and
-- their members are in its sections today. version: for whoever edits it; content_version: of what a family reads, and
-- the one they confirm.
CREATE TABLE activities.announcement (
    id                    uuid        PRIMARY KEY,
    tenant_id             uuid        NOT NULL,
    status                text        NOT NULL CHECK (status IN ('draft', 'scheduled', 'published', 'withdrawn')),
    version               bigint      NOT NULL DEFAULT 1,
    content_version       integer     NOT NULL DEFAULT 1,
    title                 text        NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    text                  text        NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
    all_sections          boolean     NOT NULL,
    section_ids           uuid[]      NOT NULL DEFAULT '{}',
    date                  date        NOT NULL,
    start_time            time,
    end_time              time,
    place                 text        CHECK (length(place) BETWEEN 1 AND 200),
    request_confirmation  boolean     NOT NULL,
    reminder_on           date,
    reminder_sent_at      timestamptz,
    publish_at            timestamptz,
    author_account_id     uuid        NOT NULL,
    author_person_id      uuid,
    created_at            timestamptz NOT NULL,
    updated_at            timestamptz NOT NULL,
    published_at          timestamptz,
    withdrawn_at          timestamptz,
    families              integer,
    recipients            integer,
    members_not_reached   integer,
    delivered             integer,
    undelivered           integer,
    deleted_at            timestamptz,
    UNIQUE (tenant_id, id),
    CHECK (all_sections = (cardinality(section_ids) = 0)),
    CHECK (end_time IS NULL OR end_time > start_time),
    CHECK (end_time IS NULL OR start_time IS NOT NULL),
    CHECK (reminder_on IS NULL OR reminder_on <= date),
    CHECK (status <> 'scheduled' OR publish_at IS NOT NULL),
    CHECK (status <> 'published' OR published_at IS NOT NULL),
    CHECK ((status = 'withdrawn') = (withdrawn_at IS NOT NULL)),
    CHECK ((published_at IS NULL) = (recipients IS NULL)),
    CHECK ((delivered IS NULL) = (undelivered IS NULL))
);
CREATE INDEX announcement_board ON activities.announcement (tenant_id, date) WHERE status = 'published';
CREATE INDEX announcement_due ON activities.announcement (tenant_id, publish_at) WHERE status = 'scheduled';
ALTER TABLE activities.announcement ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.announcement FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.announcement
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.announcement FROM ${app_role};

-- An attachment. The content is encrypted in the file store; without an announcement, nobody sees it and it is deleted.
CREATE TABLE activities.announcement_file (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL,
    account_id       uuid        NOT NULL,
    announcement_id  uuid,
    position         integer,
    status           text        NOT NULL CHECK (status IN ('pending', 'stored', 'rejected', 'deleted')),
    declared_mime    text        NOT NULL,
    declared_size    bigint      NOT NULL,
    name             text        NOT NULL,
    mime_type        text,
    size             bigint,
    created_at       timestamptz NOT NULL,
    stored_at        timestamptz,
    deleted_at       timestamptz,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, announcement_id) REFERENCES activities.announcement (tenant_id, id),
    CHECK ((announcement_id IS NULL) = (position IS NULL)),
    CHECK (announcement_id IS NULL OR status = 'stored'),
    CHECK (status <> 'stored' OR (mime_type IS NOT NULL AND size IS NOT NULL))
);
CREATE INDEX announcement_file_of ON activities.announcement_file (tenant_id, announcement_id, position);
ALTER TABLE activities.announcement_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.announcement_file FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.announcement_file
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.announcement_file FROM ${app_role};

-- Who read it (the kraal sees how many) and who confirmed it (the kraal sees who), and of which content.
CREATE TABLE activities.announcement_reading (
    tenant_id          uuid        NOT NULL,
    announcement_id    uuid        NOT NULL,
    account_id         uuid        NOT NULL,
    person_id          uuid,
    read_at            timestamptz NOT NULL,
    confirmed_at       timestamptz,
    confirmed_version  integer,
    PRIMARY KEY (tenant_id, announcement_id, account_id),
    FOREIGN KEY (tenant_id, announcement_id) REFERENCES activities.announcement (tenant_id, id),
    CHECK ((confirmed_at IS NULL) = (confirmed_version IS NULL))
);
ALTER TABLE activities.announcement_reading ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.announcement_reading FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.announcement_reading
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.announcement_reading FROM ${app_role};

-- The group's mailbox: one per group. credential (the provider's permission to send) and starting_verifier are
-- encrypted by field; of the state of a connection being made, only its hash. connection_id changes each time it is
-- connected.
CREATE TABLE activities.group_email_account (
    tenant_id              uuid        PRIMARY KEY,
    status                 text        NOT NULL DEFAULT 'none' CHECK (status IN ('none', 'connected', 'disconnected')),
    provider               text        CHECK (provider IN ('google', 'microsoft', 'local')),
    address                text,
    connection_id          uuid,
    credential             bytea,
    connected_at           timestamptz,
    connected_by           uuid,
    disconnected_at        timestamptz,
    starting_provider      text        CHECK (starting_provider IN ('google', 'microsoft', 'local')),
    starting_account_id    uuid,
    starting_state_sha256  bytea,
    starting_verifier      bytea,
    starting_expires_at    timestamptz,
    CHECK ((status = 'connected') = (credential IS NOT NULL)),
    CHECK ((status = 'none') = (connection_id IS NULL)),
    CHECK ((status = 'disconnected') = (disconnected_at IS NOT NULL)),
    CHECK ((starting_state_sha256 IS NULL) = (starting_verifier IS NULL))
);
ALTER TABLE activities.group_email_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.group_email_account FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.group_email_account
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign', 'update-period-opened',
    'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder', 'came-of-age', 'member-withdrawn',
    'section-changed', 'review-needed', 'section-to-review', 'announcement', 'announcement-reminder',
    'email-account-disconnected'));
