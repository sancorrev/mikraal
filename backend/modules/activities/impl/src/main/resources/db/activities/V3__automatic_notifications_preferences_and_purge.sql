-- activities module, package 11 (second part): automatic notifications, grouped, with each account's preferences, and
-- the purge of what finished long ago.

ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign', 'update-period-opened',
    'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder', 'came-of-age', 'member-withdrawn',
    'section-changed', 'review-needed', 'section-to-review'));

-- Those that left (or tried to) together: a retry sends the same ones again, not whatever arrived since.
ALTER TABLE activities.notification_delivery ADD COLUMN batch_id uuid;
CREATE INDEX notification_created ON activities.notification (tenant_id, created_at);

-- How many it reached, kept when its notifications are purged; null until then, and counted from them.
ALTER TABLE activities.notice ADD COLUMN delivered integer, ADD COLUMN undelivered integer,
    ADD CHECK ((delivered IS NULL) = (undelivered IS NULL));

-- The channels an account chose for a type. Not a group's (tables-without-group.yaml): protected by account. Without a
-- row, both.
CREATE TABLE activities.notification_preference (
    account_id  uuid        NOT NULL,
    type        text        NOT NULL CHECK (type IN ('notices', 'resolutions', 'requests', 'reminders', 'membership')),
    push        boolean     NOT NULL,
    email       boolean     NOT NULL,
    updated_at  timestamptz NOT NULL,
    PRIMARY KEY (account_id, type),
    CHECK (push OR email OR type = 'reminders')
);
ALTER TABLE activities.notification_preference ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities.notification_preference FORCE ROW LEVEL SECURITY;
CREATE POLICY per_account ON activities.notification_preference
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
    WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
