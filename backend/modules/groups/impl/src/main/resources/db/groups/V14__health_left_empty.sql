-- Package 08: in a review, a health record left as it was with nothing in it is kept as 'not-filled', not as 'unchanged'.
-- Earlier answers stay as they were given.
ALTER TABLE groups.update_confirmation DROP CONSTRAINT update_confirmation_blocks_check;
ALTER TABLE groups.update_confirmation ADD CONSTRAINT update_confirmation_blocks_check CHECK (
    jsonb_typeof(blocks) = 'object'
    AND blocks ?& ARRAY['data', 'guardians', 'documents', 'health']
    AND blocks - ARRAY['data', 'guardians', 'documents', 'health'] = '{}'::jsonb
    AND blocks->>'data' IN ('unchanged', 'changed')
    AND blocks->>'guardians' IN ('unchanged', 'changed')
    AND blocks->>'documents' IN ('unchanged', 'changed')
    AND blocks->>'health' IN ('unchanged', 'changed', 'not-filled'));
