-- activities module, package 14: notifications about one's data, and what is deleted with a person or an account.
ALTER TABLE activities.notification DROP CONSTRAINT notification_kind_check;
ALTER TABLE activities.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN (
    'notice', 'enrollment-update', 'request-resolved', 'document-requested', 'text-to-sign',
    'update-period-opened', 'renewal-opened', 'document-expiring', 'update-reminder', 'renewal-reminder',
    'came-of-age', 'member-withdrawn', 'section-changed', 'review-needed', 'section-to-review',
    'announcement', 'announcement-reminder', 'email-account-disconnected', 'activity-published', 'activity-changed',
    'activity-cancelled', 'activity-place-offered', 'activity-to-sign', 'activity-reminder', 'payment-requested',
    'payment-rejected', 'payment-verified', 'payment-overdue', 'payment-plan-to-confirm', 'refund-to-settle',
    'group-account-changed', 'data-export-ready', 'rights-request-resolved', 'rights-request-submitted', 'rights-request-due'));

-- These tables are never deleted from in ordinary work, and until now the application role could not. Deleting a person's
-- data (package 14) has to, so it says so first: without app.erasing in the transaction, the delete fails.
CREATE FUNCTION activities.only_when_erasing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF coalesce(current_setting('app.erasing', true), '') <> 'on' THEN
        RAISE EXCEPTION 'activities.%: rows are only deleted when erasing a person', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN OLD;
END;
$$;
GRANT DELETE ON activities.activity_signup TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON activities.activity_signup FOR EACH ROW EXECUTE FUNCTION activities.only_when_erasing();
GRANT DELETE ON activities.activity_signup_transition TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON activities.activity_signup_transition FOR EACH ROW EXECUTE FUNCTION activities.only_when_erasing();
GRANT DELETE ON activities.announcement_reading TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON activities.announcement_reading FOR EACH ROW EXECUTE FUNCTION activities.only_when_erasing();
GRANT DELETE ON activities.notice_recipient TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON activities.notice_recipient FOR EACH ROW EXECUTE FUNCTION activities.only_when_erasing();
