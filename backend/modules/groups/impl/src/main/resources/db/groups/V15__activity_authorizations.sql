-- groups module, package 12: the authorization of an activity is signed like any other text (package 06), with the same
-- versions, evidence and copies, but it is not one of the group's documents: it never appears among them. Its id is the
-- activity's.
ALTER TABLE groups.document_type ADD COLUMN purpose text NOT NULL DEFAULT 'document'
    CHECK (purpose IN ('document', 'activity-authorization'));
-- The activity says who it is for, and it is signed when signing up: nobody has it pending as a document.
ALTER TABLE groups.document_type ADD CONSTRAINT document_type_activity_authorization CHECK (
    purpose <> 'activity-authorization'
    OR (document_class = 'read-and-sign' AND answer_kind = 'acknowledge' AND validity = 'permanent' AND NOT mandatory
        AND section_ids IS NULL AND key IS NULL));
