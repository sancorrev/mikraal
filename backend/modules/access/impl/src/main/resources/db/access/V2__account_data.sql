-- Package 02: account data. Kept apart from access.account, which is read without context (by idp_subject), so
-- that only the account itself sees it: RLS forced on app.account_id.
CREATE TABLE access.account_data (
    account_id              uuid        PRIMARY KEY REFERENCES access.account (id),
    email                 text        NOT NULL,
    email_verified_at   timestamptz NOT NULL,
    name                 text,
    surnames              text,
    phone               text,
    language                 text        NOT NULL DEFAULT 'es-ES'
                                       CHECK (language IN ('es-ES', 'ca-ES', 'ca-ES-valencia', 'eu-ES')),
    adult_at       timestamptz NOT NULL,
    terms_version    text        NOT NULL,
    terms_accepted_at timestamptz NOT NULL,
    version                bigint      NOT NULL DEFAULT 1,
    updated_at         timestamptz NOT NULL,
    CONSTRAINT email_lowercase CHECK (email = lower(email))
);
CREATE INDEX account_data_email ON access.account_data (email);

ALTER TABLE access.account_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.account_data FORCE ROW LEVEL SECURITY;
CREATE POLICY per_account ON access.account_data
    USING (account_id = nullif(current_setting('app.account_id', true), '')::uuid)
    WITH CHECK (account_id = nullif(current_setting('app.account_id', true), '')::uuid);
