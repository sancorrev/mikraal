-- Package 15: paying at once all the parts that are left. Each part is still a payment; the proof is of the first of them, whose
-- reference goes in the transfer, and here are the others it pays. The receipt is of the first one too.
CREATE TABLE treasury.proof_also_pays (
    tenant_id   uuid NOT NULL,
    proof_id    uuid NOT NULL,
    payment_id  uuid NOT NULL,
    PRIMARY KEY (proof_id, payment_id),
    FOREIGN KEY (proof_id) REFERENCES treasury.proof (id),
    FOREIGN KEY (tenant_id, payment_id) REFERENCES treasury.payment (tenant_id, id)
);
CREATE INDEX proof_also_pays_payment ON treasury.proof_also_pays (payment_id);
ALTER TABLE treasury.proof_also_pays ENABLE ROW LEVEL SECURITY;
ALTER TABLE treasury.proof_also_pays FORCE ROW LEVEL SECURITY;
CREATE POLICY group_isolation ON treasury.proof_also_pays
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON treasury.proof_also_pays FROM ${app_role};

-- Every payment of every proof.
CREATE VIEW treasury.proof_pays WITH (security_invoker = true) AS
    SELECT tenant_id, id AS proof_id, payment_id FROM treasury.proof
    UNION ALL
    SELECT tenant_id, proof_id, payment_id FROM treasury.proof_also_pays;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON treasury.proof_pays FROM ${app_role};

-- An activity can be paid in parts too. Those already asked for are the only one of its signup.
ALTER TABLE treasury.payment ADD COLUMN source_position integer CHECK (source_position > 0);
ALTER TABLE treasury.payment ADD COLUMN source_parts integer CHECK (source_parts > 0);
ALTER TABLE treasury.payment ADD CHECK ((source_position IS NULL) = (source_parts IS NULL));
ALTER TABLE treasury.payment ADD CHECK (source_position IS NULL OR source_id IS NOT NULL);
DROP INDEX treasury.payment_source;
CREATE UNIQUE INDEX payment_source ON treasury.payment (tenant_id, source_id, coalesce(source_position, 1))
    WHERE source_id IS NOT NULL AND status <> 'cancelled';

ALTER TABLE treasury.payment_transition DROP CONSTRAINT payment_transition_reason_check;
ALTER TABLE treasury.payment_transition ADD CONSTRAINT payment_transition_reason_check CHECK (reason IN ('signup-cancelled', 'activity-cancelled',
    'activity-free', 'member-withdrawn', 'fee-closed', 'instalments-changed'));
