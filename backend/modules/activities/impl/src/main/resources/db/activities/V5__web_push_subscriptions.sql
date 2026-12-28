-- activities module, package 11: the families app is a PWA, so a device is no longer a phone with a token of FCM or APNs
-- but a browser with its Web Push subscription: where its push service takes the messages, and the two keys they are
-- encrypted with.

-- What was registered cannot be turned into a subscription: the app registers again each time it opens. TRUNCATE, because
-- device has RLS forced also for its owner and a DELETE without an account would leave its rows there.
TRUNCATE activities.device, activities.device_token_owner;

ALTER TABLE activities.device DROP COLUMN platform;
ALTER TABLE activities.device DROP COLUMN token;
ALTER TABLE activities.device RENAME COLUMN token_sha256 TO endpoint_sha256;
ALTER TABLE activities.device
    ADD COLUMN endpoint text NOT NULL CHECK (endpoint LIKE 'https://%' AND length(endpoint) <= 2048),
    ADD COLUMN p256dh   text NOT NULL CHECK (length(p256dh) = 87),
    ADD COLUMN auth     text NOT NULL CHECK (length(auth) = 22);

-- The last account that registered each subscription. Still only a hash and ids.
ALTER TABLE activities.device_token_owner RENAME TO device_endpoint_owner;
ALTER TABLE activities.device_endpoint_owner RENAME COLUMN token_sha256 TO endpoint_sha256;
