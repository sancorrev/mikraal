-- Package 02 (S192): how long a session lasts is decided here, web by web, and not by the provider.

-- Until when the provider would still renew it. expires_at is now the time without use, and never later than this.
ALTER TABLE access.web_session ADD COLUMN renewable_until timestamptz;
UPDATE access.web_session SET renewable_until = expires_at;
ALTER TABLE access.web_session ALTER COLUMN renewable_until SET NOT NULL;
CREATE INDEX web_session_sid ON access.web_session (sid);

-- When the person set off for the provider: they must have identified themselves there afterwards. The attempts under way
-- (one hour at most) count from now.
ALTER TABLE access.sign_in_attempt ADD COLUMN started_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE access.sign_in_attempt ALTER COLUMN started_at DROP DEFAULT;
