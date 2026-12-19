-- Data keys per group and round, stored wrapped by the master key (KeyStore).
-- Destroying a key (wrapped_key set to NULL) makes the fields encrypted with it unreadable.
CREATE TABLE platform.data_keys (
    tenant_id      uuid        NOT NULL,
    round_id       uuid        NOT NULL,
    wrapped_key bytea,
    created_at      timestamptz NOT NULL,
    destroyed_at   timestamptz,
    PRIMARY KEY (tenant_id, round_id),
    CONSTRAINT destroyed_without_key CHECK ((wrapped_key IS NULL) = (destroyed_at IS NOT NULL))
);
ALTER TABLE platform.data_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.data_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON platform.data_keys
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
-- A key is never deleted: it is destroyed. That keeps a record of when.
REVOKE DELETE ON platform.data_keys FROM ${app_role};

-- Insert-only audit: who, on behalf of which position or link, which data, when and why.
CREATE TABLE platform.audit (
    id           uuid        PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    account_id    uuid,
    on_behalf_of text,
    data         text        NOT NULL,
    action       text        NOT NULL,
    subject_id    uuid,
    reason       text,
    occurred_at       timestamptz NOT NULL
);
CREATE INDEX audit_subject ON platform.audit (tenant_id, subject_id, occurred_at);
ALTER TABLE platform.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.audit FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON platform.audit
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON platform.audit FROM ${app_role};

CREATE FUNCTION platform.audit_insert_only() RETURNS trigger
    LANGUAGE plpgsql AS
$$
BEGIN
    RAISE EXCEPTION 'The audit is insert only' USING ERRCODE = 'insufficient_privilege';
END
$$;
CREATE TRIGGER audit_no_update BEFORE UPDATE OR DELETE ON platform.audit
    FOR EACH ROW EXECUTE FUNCTION platform.audit_insert_only();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON platform.audit
    FOR EACH STATEMENT EXECUTE FUNCTION platform.audit_insert_only();

-- Events that could not be delivered or arrived without a group. Group-less table (it is in the reviewed list):
-- it only stores type, identifier and a technical reason, never the event content.
CREATE TABLE platform.event_errors (
    id            uuid        PRIMARY KEY,
    origin        text        NOT NULL,
    type          text,
    event_id     uuid,
    tenant_id     uuid,
    reason        text        NOT NULL,
    registered_at timestamptz NOT NULL
);
REVOKE UPDATE, DELETE ON platform.event_errors FROM ${app_role};
