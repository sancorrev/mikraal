-- activities module, package 11 (first part): the notice a scouter sends to the families of their section, the queue
-- of notifications that leave by push and email, and the devices push goes to.
-- (V1.5 is common to every module, so the module's own start at V2.) No foreign keys to other schemas: section_id,
-- member_ids and account ids belong to groups and access.

-- A notice. The text is written by a person: it is only read in the app, never sent in a push nor an email. It is
-- neither edited nor withdrawn, so the application role cannot delete it.
CREATE TABLE activities.notice (
    id                   uuid        PRIMARY KEY,
    tenant_id            uuid        NOT NULL,
    section_id           uuid        NOT NULL,
    text                 text        NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
    sender_account_id    uuid        NOT NULL,
    sender_person_id     uuid,
    sent_at              timestamptz NOT NULL,
    families             integer     NOT NULL,
    recipients           integer     NOT NULL,
    members_not_reached  integer     NOT NULL,
    version              bigint      NOT NULL DEFAULT 1,
    deleted_at           timestamptz,
    UNIQUE (tenant_id, id)
);
CREATE INDEX notice_sent ON activities.notice (tenant_id, sent_at, id);
ALTER TABLE activities.notice ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.notice FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.notice
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.notice FROM ${app_role};

-- Who received it, fixed when it was sent: one row per account, with the members it was for.
CREATE TABLE activities.notice_recipient (
    tenant_id   uuid        NOT NULL,
    notice_id   uuid        NOT NULL,
    account_id  uuid        NOT NULL,
    member_ids  uuid[]      NOT NULL CHECK (cardinality(member_ids) > 0),
    read_at     timestamptz,
    PRIMARY KEY (tenant_id, notice_id, account_id),
    FOREIGN KEY (tenant_id, notice_id) REFERENCES activities.notice (tenant_id, id)
);
CREATE INDEX notice_recipient_account ON activities.notice_recipient (tenant_id, account_id);
ALTER TABLE activities.notice_recipient ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.notice_recipient FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.notice_recipient
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON activities.notice_recipient FROM ${app_role};

-- Something to tell an account, whatever the channels. Identifiers only: the text comes from the template of its kind
-- when it leaves. dedup_key: what must not be told twice to the same account.
CREATE TABLE activities.notification (
    id            uuid        PRIMARY KEY,
    tenant_id     uuid        NOT NULL,
    account_id    uuid        NOT NULL,
    kind          text        NOT NULL CHECK (kind IN ('notice')),
    dedup_key     text        NOT NULL,
    reference_id  uuid        NOT NULL,
    section_id    uuid,
    member_ids    uuid[]      NOT NULL,
    created_at    timestamptz NOT NULL,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, account_id, dedup_key)
);
CREATE INDEX notification_reference ON activities.notification (tenant_id, kind, reference_id);
ALTER TABLE activities.notification ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.notification FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.notification
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Its way out through each channel, each with its own retries. done_devices: the phones that already have it, so
-- that retrying one does not repeat it on the others. outcome: a code, never a provider's message.
CREATE TABLE activities.notification_delivery (
    tenant_id        uuid        NOT NULL,
    notification_id  uuid        NOT NULL,
    channel          text        NOT NULL CHECK (channel IN ('push', 'email')),
    status           text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'skipped', 'failed')),
    outcome          text,
    attempts         integer     NOT NULL DEFAULT 0,
    next_attempt_at  timestamptz NOT NULL,
    done_devices     uuid[]      NOT NULL DEFAULT '{}',
    finished_at      timestamptz,
    PRIMARY KEY (tenant_id, notification_id, channel),
    FOREIGN KEY (tenant_id, notification_id) REFERENCES activities.notification (tenant_id, id),
    CHECK ((status = 'pending') = (finished_at IS NULL))
);
CREATE INDEX notification_delivery_pending ON activities.notification_delivery (tenant_id, next_attempt_at)
    WHERE status = 'pending';
ALTER TABLE activities.notification_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.notification_delivery FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON activities.notification_delivery
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- An account's phones. Not a group's (tables-without-group.yaml): protected by account. The id is the installation's,
-- so the same phone can have a row in each account that used it; device_token_owner says whose it is now.
CREATE TABLE activities.device (
    account_id     uuid        NOT NULL,
    id             uuid        NOT NULL,
    platform       text        NOT NULL CHECK (platform IN ('android', 'ios')),
    token          text        NOT NULL,
    token_sha256   bytea       NOT NULL,
    registered_at  timestamptz NOT NULL,
    PRIMARY KEY (account_id, id)
);
ALTER TABLE activities.device ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.device FORCE ROW LEVEL SECURITY;
CREATE POLICY per_account ON activities.device
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
    WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);

-- The last account that registered each push token: a phone that changes hands never gets the previous person's.
-- Only a hash and ids; no RLS, because it has to be taken from an account that is not the current one.
CREATE TABLE activities.device_token_owner (
    token_sha256  bytea       PRIMARY KEY,
    account_id    uuid        NOT NULL,
    device_id     uuid        NOT NULL,
    taken_at      timestamptz NOT NULL
);
