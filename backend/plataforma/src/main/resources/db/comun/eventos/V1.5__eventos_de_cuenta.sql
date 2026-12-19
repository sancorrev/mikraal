-- Común a los módulos de dominio (paquete 02).
--
-- Eventos de cuenta: los que no pertenecen a ningún grupo porque tratan de la cuenta, única en toda la
-- plataforma (acceso.cuenta-creada.v1). Llevan la extensión cuentaid en lugar de tenantid y solo
-- identificadores en sus datos. Sin RLS: no hay datos de grupo (ver tablas-sin-grupo.yaml).
CREATE TABLE ${esquema}.outbox_cuentas (
    id              uuid        PRIMARY KEY,
    cuenta_id       uuid        NOT NULL,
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
CREATE INDEX outbox_cuentas_pendientes ON ${esquema}.outbox_cuentas (proximo_intento, id)
    WHERE entregado_en IS NULL AND fallido_en IS NULL;

CREATE TABLE ${esquema}.eventos_cuenta_procesados (
    consumidor   text        NOT NULL,
    evento_id    uuid        NOT NULL,
    cuenta_id    uuid        NOT NULL,
    procesado_en timestamptz NOT NULL,
    PRIMARY KEY (consumidor, evento_id)
);
