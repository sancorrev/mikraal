-- Package 13: when the price of a signup stopped being asked for, because it was paid or the treasury decided so. How much and
-- how is only in the treasury module.
ALTER TABLE activities.activity_signup ADD COLUMN payment_settled_at timestamptz;

-- What is told about payments. The queue has the kind and the ids, never a title nor an amount.
ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign', 'update-period-opened',
    'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder', 'came-of-age', 'member-withdrawn',
    'section-changed', 'review-needed', 'section-to-review', 'announcement', 'announcement-reminder',
    'email-account-disconnected', 'activity-published', 'activity-changed', 'activity-cancelled', 'activity-place-offered',
    'activity-to-sign', 'activity-reminder', 'payment-requested', 'payment-rejected', 'payment-verified', 'payment-overdue',
    'payment-plan-to-confirm', 'refund-to-settle', 'group-account-changed'));
