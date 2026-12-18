-- Común a los módulos de dominio.
--
-- outbox: eventos que publica el módulo, escritos en la misma transacción que el cambio. El repartidor los
-- entrega dentro del proceso, recorriendo los grupos de uno en uno.
CREATE TABLE ${esquema}.outbox (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
    tipo            text        NOT NULL,
    schema_version  integer     NOT NULL,
    sobre           jsonb       NOT NULL,
    creado_en       timestamptz NOT NULL,
    intentos        integer     NOT NULL DEFAULT 0,
    proximo_intento timestamptz NOT NULL,
    ultimo_error    text,
    entregado_en    timestamptz,
    fallido_en      timestamptz
);
CREATE INDEX outbox_pendientes ON ${esquema}.outbox (tenant_id, proximo_intento, id)
    WHERE entregado_en IS NULL AND fallido_en IS NULL;

ALTER TABLE ${esquema}.outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${esquema}.outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON ${esquema}.outbox
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- eventos_procesados: lo que cada consumidor de este módulo ya ha procesado. Si un evento llega dos veces,
-- se actúa una sola.
CREATE TABLE ${esquema}.eventos_procesados (
    tenant_id    uuid        NOT NULL,
    consumidor   text        NOT NULL,
    evento_id    uuid        NOT NULL,
    procesado_en timestamptz NOT NULL,
    PRIMARY KEY (consumidor, evento_id)
);

ALTER TABLE ${esquema}.eventos_procesados ENABLE ROW LEVEL SECURITY;
ALTER TABLE ${esquema}.eventos_procesados FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON ${esquema}.eventos_procesados
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
