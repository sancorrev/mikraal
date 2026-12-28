-- Package 02 (S212): each web of a browser has its own active group, although both share the provider's session. A session
-- used with a token in the header, without a web, keeps its group in access.session.
-- Whoever had a group chosen in a browser chooses it again: the one there was did not say in which web.
CREATE TABLE access.session_web_group (
    sid         text        NOT NULL REFERENCES access.session (sid) ON DELETE CASCADE,
    web         text        NOT NULL,
    account_id  uuid        NOT NULL REFERENCES access.account (id),
    tenant_id   uuid        NOT NULL,
    changed_at  timestamptz NOT NULL,
    PRIMARY KEY (sid, web)
);
CREATE INDEX session_web_group_account ON access.session_web_group (account_id);

-- As access.session: read before the group is set, so the account protects it.
ALTER TABLE access.session_web_group ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.session_web_group FORCE ROW LEVEL SECURITY;
CREATE POLICY per_account ON access.session_web_group
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
    WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
