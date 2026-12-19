-- Common to the domain modules.
--
-- outbox: events the module publishes, written in the same transaction as the change. The dispatcher
-- delivers them in-process, walking the groups one by one.
CREATE TABLE ${schema}.outbox (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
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
CREATE INDEX outbox_pending ON ${schema}.outbox (tenant_id, next_attempt_at, id)
    WHERE delivered_at IS NULL AND failed_at IS NULL;

ALTER TABLE ${schema}.outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${schema}.outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON ${schema}.outbox
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- processed_events: what each consumer of this module has already processed. If an event arrives twice,
-- it acts only once.
CREATE TABLE ${schema}.processed_events (
    tenant_id    uuid        NOT NULL,
    consumer   text        NOT NULL,
    event_id    uuid        NOT NULL,
    processed_at timestamptz NOT NULL,
    PRIMARY KEY (consumer, event_id)
);

ALTER TABLE ${schema}.processed_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${schema}.processed_events FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON ${schema}.processed_events
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
