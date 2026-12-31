-- Package 17: a payment that was marked as paid by hand is to be paid again.
ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign',
    'update-period-opened', 'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder',
    'came-of-age', 'member-withdrawn', 'section-changed', 'review-needed', 'section-to-review',
    'announcement', 'announcement-reminder', 'email-account-disconnected', 'activity-published', 'activity-changed',
    'activity-cancelled', 'activity-place-offered', 'activity-to-sign', 'activity-reminder', 'payment-requested',
    'payment-rejected', 'payment-verified', 'payment-overdue', 'payment-reopened', 'payment-plan-to-confirm', 'refund-to-settle',
    'group-account-changed', 'data-export-ready', 'rights-request-resolved', 'rights-request-submitted', 'rights-request-due'));
