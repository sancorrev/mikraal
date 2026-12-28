-- Package 02 (D8): browser sessions. The browser holds a random identifier in a cookie; here there is only its SHA-256 and
-- the provider's tokens encrypted with a key derived from that identifier (OpaqueSecret). No RLS: they are looked up by
-- that hash before knowing who it is, and hold no readable personal data.
CREATE TABLE access.web_session (
    id_hash           bytea       PRIMARY KEY,
    web               text        NOT NULL,
    idp_subject       text        NOT NULL,
    sid               text        NOT NULL,
    access_token      bytea       NOT NULL,
    refresh_token     bytea       NOT NULL,
    access_expires_at timestamptz NOT NULL,
    -- When the provider stops renewing it, and never later than ends_at.
    expires_at        timestamptz NOT NULL,
    ends_at           timestamptz NOT NULL,
    -- One request renews at a time: the provider accepts each refresh token once.
    renewals          bigint      NOT NULL DEFAULT 0,
    renewing_until    timestamptz,
    -- Closed here, pending to close at the provider.
    closed_at         timestamptz,
    created_at        timestamptz NOT NULL
);
CREATE INDEX web_session_subject ON access.web_session (idp_subject);
CREATE INDEX web_session_expires ON access.web_session (expires_at);

-- An attempt to sign in, between going to the provider and coming back. It works once.
CREATE TABLE access.sign_in_attempt (
    id_hash    bytea       PRIMARY KEY,
    web        text        NOT NULL,
    state_hash bytea       NOT NULL,
    nonce      bytea       NOT NULL,
    verifier   bytea       NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sign_in_attempt_expires ON access.sign_in_attempt (expires_at);
