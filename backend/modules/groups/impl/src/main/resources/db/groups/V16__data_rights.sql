-- groups module, package 14: the copy of one's data, requests to leave the group or have the data deleted, and the deletion.

-- The copy an account asks for. people: the rights it had over each person when it was made; losing one closes the copy.
-- The file is outside, encrypted with the group's key, and is deleted when it expires.
CREATE TABLE groups.data_export (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES groups.scout_group (id),
    account_id       uuid        NOT NULL,
    member_id        uuid,
    language         text        NOT NULL,
    status           text        NOT NULL CHECK (status IN ('preparing', 'ready', 'failed', 'expired')),
    requested_at     timestamptz NOT NULL,
    attempts         integer     NOT NULL DEFAULT 0,
    next_attempt_at  timestamptz NOT NULL,
    people           jsonb       NOT NULL DEFAULT '{}',
    size             bigint,
    files_left_out   integer,
    ready_at         timestamptz,
    expires_at       timestamptz,
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    CHECK ((status IN ('ready', 'expired')) = (ready_at IS NOT NULL)),
    CHECK ((ready_at IS NULL) = (expires_at IS NULL)),
    CHECK (status <> 'ready' OR size IS NOT NULL)
);
CREATE INDEX data_export_account ON groups.data_export (tenant_id, account_id, requested_at DESC);
CREATE INDEX data_export_to_prepare ON groups.data_export (tenant_id, next_attempt_at) WHERE status = 'preparing';
ALTER TABLE groups.data_export ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.data_export FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.data_export
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- What a family asks the group: to leave, or for the data to be deleted. submitted, then accepted, rejected or cancelled;
-- accepted ends in completed, when the last day has passed and, for an erasure, every module has deleted its part. The row
-- stays as the proof that it was asked for and answered: once the person is deleted, it names nobody.
CREATE TABLE groups.rights_request (
    id                    uuid        PRIMARY KEY,
    tenant_id             uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id             uuid        NOT NULL,
    kind                  text        NOT NULL CHECK (kind IN ('withdrawal', 'erasure')),
    status                text        NOT NULL CHECK (status IN ('submitted', 'accepted', 'rejected', 'cancelled', 'completed')),
    account_id            uuid        NOT NULL,
    submitter_person_id   uuid        NOT NULL,
    capacity              text        NOT NULL CHECK (capacity IN ('guardian', 'holder')),
    submitted_at          timestamptz NOT NULL,
    answer_by             date        NOT NULL,
    due_told_at           timestamptz,
    resolved_at           timestamptz,
    resolved_by           uuid,
    resolver_person_id    uuid,
    reason                text        CHECK (length(reason) BETWEEN 1 AND 1000),
    last_day              date,
    erase_from            timestamptz,
    others                uuid[],
    completed_at          timestamptz,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, member_id) REFERENCES groups.person (tenant_id, id),
    CHECK ((status = 'submitted') = (resolved_at IS NULL)),
    CHECK ((status = 'rejected') = (reason IS NOT NULL)),
    CHECK ((status = 'completed') = (completed_at IS NOT NULL)),
    CHECK (status NOT IN ('accepted', 'completed') OR resolved_by IS NOT NULL)
);
CREATE UNIQUE INDEX rights_request_one_open ON groups.rights_request (tenant_id, member_id) WHERE status IN ('submitted', 'accepted');
CREATE INDEX rights_request_inbox ON groups.rights_request (tenant_id, status, answer_by);
ALTER TABLE groups.rights_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.rights_request FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.rights_request
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE DELETE, TRUNCATE ON groups.rights_request FROM ${app_role};

-- Which modules have already deleted their part: if it stops halfway, it goes on with the next one.
CREATE TABLE groups.erasure_step (
    tenant_id    uuid        NOT NULL,
    request_id   uuid        NOT NULL,
    module       text        NOT NULL,
    done_at      timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, request_id, module),
    FOREIGN KEY (tenant_id, request_id) REFERENCES groups.rights_request (tenant_id, id)
);
ALTER TABLE groups.erasure_step ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.erasure_step FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.erasure_step
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON groups.erasure_step FROM ${app_role};

-- Who a deleted person was, encrypted, only as long as something that names them by id has to be kept (signatures, receipts).
-- No operation of the product reads it. When its term ends the row goes, and what is left names nobody.
CREATE TABLE groups.blocked_identity (
    tenant_id   uuid        NOT NULL REFERENCES groups.scout_group (id),
    person_id   uuid        NOT NULL,
    content     bytea       NOT NULL,
    keep_until  date        NOT NULL,
    created_at  timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, person_id)
);
ALTER TABLE groups.blocked_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.blocked_identity FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.blocked_identity
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, TRUNCATE ON groups.blocked_identity FROM ${app_role};

-- These tables are never deleted from in ordinary work, and until now the application role could not. Deleting a person's
-- data (package 14) has to, so it says so first: without app.erasing in the transaction, the delete fails.
CREATE FUNCTION groups.only_when_erasing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF coalesce(current_setting('app.erasing', true), '') <> 'on' THEN
        RAISE EXCEPTION 'groups.%: rows are only deleted when erasing a person', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN OLD;
END;
$$;
GRANT DELETE ON groups.health_record_version TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.health_record_version FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
GRANT DELETE ON groups.health_change_request TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.health_change_request FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
GRANT DELETE ON groups.member_data_change_request TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.member_data_change_request FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
GRANT DELETE ON groups.renewal TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.renewal FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
GRANT DELETE ON groups.round_stay TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.round_stay FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
GRANT DELETE ON groups.update_confirmation TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON groups.update_confirmation FOR EACH ROW EXECUTE FUNCTION groups.only_when_erasing();
