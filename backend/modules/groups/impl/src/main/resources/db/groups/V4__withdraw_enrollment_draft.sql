-- groups module, package 04: a family can withdraw a draft it no longer wants (S48). Otherwise an abandoned
-- draft would count forever towards the limit of open applications per account.
ALTER TABLE groups.enrollment_application DROP CONSTRAINT enrollment_application_check1;
ALTER TABLE groups.enrollment_application
    ADD CONSTRAINT enrollment_application_submitted CHECK (status IN ('draft', 'withdrawn') OR submitted_at IS NOT NULL);
