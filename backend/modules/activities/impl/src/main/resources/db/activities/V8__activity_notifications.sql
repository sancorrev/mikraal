-- Package 12: what the group tells about its activities. The queue has the kind and the ids, never what it says.
ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign', 'update-period-opened',
    'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder', 'came-of-age', 'member-withdrawn',
    'section-changed', 'review-needed', 'section-to-review', 'announcement', 'announcement-reminder',
    'email-account-disconnected', 'activity-published', 'activity-changed', 'activity-cancelled', 'activity-place-offered',
    'activity-to-sign', 'activity-reminder'));
