-- access module, package 14: deleting an account. From the first moment nobody can sign in with it; the rest is a list of
-- steps, one per group and module, that goes on from where it stopped.
CREATE TABLE access.account_deletion (
    account_id        uuid        PRIMARY KEY REFERENCES access.account (id),
    -- The provider's user, only until it is deleted there. Its hash stays, so that a token still valid opens nothing.
    provider_subject  text,
    subject_sha256    bytea       NOT NULL CHECK (length(subject_sha256) = 32),
    requested_at      timestamptz NOT NULL,
    attempts          integer     NOT NULL DEFAULT 0,
    next_attempt_at   timestamptz NOT NULL,
    finished_at       timestamptz,
    CHECK (finished_at IS NULL OR provider_subject IS NULL)
);
CREATE INDEX account_deletion_subject ON access.account_deletion (subject_sha256);
CREATE INDEX account_deletion_pending ON access.account_deletion (next_attempt_at) WHERE finished_at IS NULL;

-- The groups it was in and who it was there, noted at the start: the links are closed on the way.
CREATE TABLE access.account_deletion_group (
    account_id  uuid    NOT NULL REFERENCES access.account_deletion (account_id),
    group_id    uuid    NOT NULL,
    person_ids  uuid[]  NOT NULL,
    PRIMARY KEY (account_id, group_id)
);

CREATE TABLE access.account_deletion_step (
    account_id  uuid        NOT NULL REFERENCES access.account_deletion (account_id),
    step        text        NOT NULL,
    done_at     timestamptz NOT NULL,
    PRIMARY KEY (account_id, step)
);
