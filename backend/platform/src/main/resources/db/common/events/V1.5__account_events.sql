-- Common to the domain modules (package 02).
--
-- Account events: those that belong to no group because they are about the account, unique across the whole
-- platform (access.account-created.v1). They carry the accountid extension instead of tenantid and only
-- identifiers in their data. No RLS: there is no group data (see tables-without-group.yaml).
CREATE TABLE ${schema}.account_outbox (
    id              uuid        PRIMARY KEY,
    account_id       uuid        NOT NULL,
    type            text        NOT NULL,
    schema_version  integer     NOT NULL,
    envelope           jsonb       NOT NULL,
    created_at       timestamptz NOT NULL,
    attempts        integer     NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL,
    last_error    text,
    delivered_at    timestamptz,
    failed_at      timestamptz
);
CREATE INDEX account_outbox_pending ON ${schema}.account_outbox (next_attempt_at, id)
    WHERE delivered_at IS NULL AND failed_at IS NULL;

CREATE TABLE ${schema}.processed_account_events (
    consumer   text        NOT NULL,
    event_id    uuid        NOT NULL,
    account_id    uuid        NOT NULL,
    processed_at timestamptz NOT NULL,
    PRIMARY KEY (consumer, event_id)
);
