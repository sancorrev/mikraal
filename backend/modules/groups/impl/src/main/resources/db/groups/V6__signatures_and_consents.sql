-- groups module, package 06: texts to read and sign, their versions and the signatures.
-- A signed text never changes and a signature is never modified or deleted: the application role may only read and
-- insert, and a trigger refuses any change even to the owner (S62).

-- "read-and-sign" types say how they are answered: acknowledge (sign that it was read) or yes-no (a consent, such as
-- image rights, where "no" also completes the document). A consent is signed again every round.
ALTER TABLE groups.document_type ADD COLUMN answer_kind text CHECK (answer_kind IN ('acknowledge', 'yes-no'));
ALTER TABLE groups.document_type ADD CONSTRAINT document_type_answer_kind CHECK (
    (document_class = 'read-and-sign') = (answer_kind IS NOT NULL)
    AND (document_class <> 'read-and-sign' OR (category = 'administrative' AND validity IN ('round', 'permanent')))
    AND (answer_kind IS DISTINCT FROM 'yes-no' OR validity = 'round'));

-- A published version of a type's text. Editing a text publishes a new version; whoever signed an earlier one does not
-- sign again unless the group asks for it (requires_new_signature).
CREATE TABLE groups.document_text (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL REFERENCES groups.scout_group (id),
    document_type_id       uuid        NOT NULL,
    version                integer     NOT NULL CHECK (version > 0),
    requires_new_signature boolean     NOT NULL DEFAULT false,
    published_at           timestamptz NOT NULL,
    published_by           uuid,
    UNIQUE (tenant_id, document_type_id, version),
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, document_type_id) REFERENCES groups.document_type (tenant_id, id)
);
ALTER TABLE groups.document_text ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_text FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_text
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- The exact text of a version, per language and wording: guardian of a minor, adult member, or a relative on behalf of
-- an adult member. sha256 is the hex digest of body in UTF-8, the text the API serves.
CREATE TABLE groups.document_text_wording (
    tenant_id uuid NOT NULL,
    text_id   uuid NOT NULL,
    language  text NOT NULL CHECK (language IN ('es-ES', 'ca-ES', 'ca-ES-valencia', 'eu-ES')),
    wording   text NOT NULL CHECK (wording IN ('guardian', 'adult', 'on-behalf')),
    body      text NOT NULL CHECK (length(body) BETWEEN 1 AND 50000),
    sha256    text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    PRIMARY KEY (tenant_id, text_id, language, wording),
    FOREIGN KEY (tenant_id, text_id) REFERENCES groups.document_text (tenant_id, id)
);
ALTER TABLE groups.document_text_wording ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.document_text_wording FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.document_text_wording
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- The evidence of a simple signature. The last one of a member and type in a round is the answer that counts; earlier
-- ones are kept (replaces points to the one it replaced).
CREATE TABLE groups.signature (
    id                     uuid        PRIMARY KEY,
    tenant_id              uuid        NOT NULL REFERENCES groups.scout_group (id),
    member_id              uuid        NOT NULL,
    document_type_id       uuid        NOT NULL,
    round_id               uuid        NOT NULL,
    text_id                uuid        NOT NULL,
    text_version           integer     NOT NULL,
    language               text        NOT NULL,
    wording                text        NOT NULL CHECK (wording IN ('guardian', 'adult', 'on-behalf')),
    sha256                 text        NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    answer                 text        NOT NULL CHECK (answer IN ('signed', 'yes', 'no')),
    account_id             uuid        NOT NULL,
    signer_person_id       uuid        NOT NULL,
    capacity               text        NOT NULL CHECK (capacity IN ('guardian', 'holder', 'on-behalf')),
    authorization_confirmed boolean,
    right_held             text        NOT NULL CHECK (right_held IN ('sign', 'holder')),
    signed_at              timestamptz NOT NULL,
    app_version            text        CHECK (length(app_version) <= 40),
    method                 text        NOT NULL CHECK (method IN ('simple')),
    replaces               uuid,
    FOREIGN KEY (tenant_id, text_id, language, wording) REFERENCES groups.document_text_wording (tenant_id, text_id, language, wording),
    CHECK ((capacity = 'on-behalf') = (authorization_confirmed IS NOT NULL)),
    CHECK ((capacity = 'holder') = (right_held = 'holder')),
    CHECK ((capacity = 'holder') = (signer_person_id = member_id))
);
CREATE INDEX signature_member_type ON groups.signature (tenant_id, member_id, document_type_id, round_id, signed_at DESC);
ALTER TABLE groups.signature ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups.signature FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON groups.signature
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Immutable: read and insert only.
REVOKE UPDATE, DELETE, TRUNCATE ON groups.document_text, groups.document_text_wording, groups.signature FROM ${app_role};

CREATE FUNCTION groups.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'groups.%: rows are immutable', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END;
$$;
CREATE TRIGGER signature_immutable BEFORE UPDATE OR DELETE ON groups.signature
    FOR EACH ROW EXECUTE FUNCTION groups.refuse_change();
CREATE TRIGGER document_text_immutable BEFORE UPDATE OR DELETE ON groups.document_text
    FOR EACH ROW EXECUTE FUNCTION groups.refuse_change();
CREATE TRIGGER document_text_wording_immutable BEFORE UPDATE OR DELETE ON groups.document_text_wording
    FOR EACH ROW EXECUTE FUNCTION groups.refuse_change();
