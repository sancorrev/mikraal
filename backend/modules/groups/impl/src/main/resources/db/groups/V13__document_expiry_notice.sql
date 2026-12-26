-- groups module, package 11 (second part): the families are told once that a document is about to expire. The mark is
-- on the version itself, so a newer one is told about again in its own time.
ALTER TABLE groups.document_version ADD COLUMN expiry_told_at timestamptz;
CREATE INDEX document_version_expiry ON groups.document_version (tenant_id, expires_on)
    WHERE valid_to IS NULL AND expires_on IS NOT NULL AND expiry_told_at IS NULL;
