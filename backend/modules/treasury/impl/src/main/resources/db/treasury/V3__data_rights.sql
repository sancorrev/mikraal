-- treasury module, package 14: what is deleted with an account. Payments, proofs and receipts are kept (retention).
-- These tables are never deleted from in ordinary work, and until now the application role could not. Deleting a person's
-- data (package 14) has to, so it says so first: without app.erasing in the transaction, the delete fails.
CREATE FUNCTION treasury.only_when_erasing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF coalesce(current_setting('app.erasing', true), '') <> 'on' THEN
        RAISE EXCEPTION 'treasury.%: rows are only deleted when erasing a person', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN OLD;
END;
$$;
GRANT DELETE ON treasury.group_account_acknowledgement TO ${app_role};
CREATE TRIGGER only_when_erasing BEFORE DELETE ON treasury.group_account_acknowledgement FOR EACH ROW EXECUTE FUNCTION treasury.only_when_erasing();
