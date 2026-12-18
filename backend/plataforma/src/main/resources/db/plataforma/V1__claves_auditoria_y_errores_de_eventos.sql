-- Claves de datos por grupo y ronda, guardadas envueltas por la clave maestra (AlmacenDeClaves).
-- Destruir una clave (clave_envuelta a NULL) deja ilegibles los campos cifrados con ella.
CREATE TABLE plataforma.claves_datos (
    tenant_id      uuid        NOT NULL,
    ronda_id       uuid        NOT NULL,
    clave_envuelta bytea,
    creada_en      timestamptz NOT NULL,
    destruida_en   timestamptz,
    PRIMARY KEY (tenant_id, ronda_id),
    CONSTRAINT destruida_sin_clave CHECK ((clave_envuelta IS NULL) = (destruida_en IS NOT NULL))
);
ALTER TABLE plataforma.claves_datos ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.claves_datos FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON plataforma.claves_datos
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
-- Una clave no se borra: se destruye. Así queda constancia de cuándo.
REVOKE DELETE ON plataforma.claves_datos FROM ${rol_app};

-- Auditoría de solo inserción: quién, en nombre de qué cargo o vínculo, qué dato, cuándo y con qué motivo.
CREATE TABLE plataforma.auditoria (
    id           uuid        PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    cuenta_id    uuid,
    en_nombre_de text,
    dato         text        NOT NULL,
    accion       text        NOT NULL,
    sujeto_id    uuid,
    motivo       text,
    cuando       timestamptz NOT NULL
);
CREATE INDEX auditoria_sujeto ON plataforma.auditoria (tenant_id, sujeto_id, cuando);
ALTER TABLE plataforma.auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE plataforma.auditoria FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON plataforma.auditoria
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
REVOKE UPDATE, DELETE, TRUNCATE ON plataforma.auditoria FROM ${rol_app};

CREATE FUNCTION plataforma.auditoria_solo_insercion() RETURNS trigger
    LANGUAGE plpgsql AS
$$
BEGIN
    RAISE EXCEPTION 'La auditoría es de solo inserción' USING ERRCODE = 'insufficient_privilege';
END
$$;
CREATE TRIGGER auditoria_sin_cambios BEFORE UPDATE OR DELETE ON plataforma.auditoria
    FOR EACH ROW EXECUTE FUNCTION plataforma.auditoria_solo_insercion();
CREATE TRIGGER auditoria_sin_vaciado BEFORE TRUNCATE ON plataforma.auditoria
    FOR EACH STATEMENT EXECUTE FUNCTION plataforma.auditoria_solo_insercion();

-- Eventos que no se pudieron entregar o que llegaron sin grupo. Tabla sin grupo (está en la lista revisada):
-- solo guarda tipo, identificador y un motivo técnico, nunca el contenido del evento.
CREATE TABLE plataforma.eventos_error (
    id            uuid        PRIMARY KEY,
    origen        text        NOT NULL,
    tipo          text,
    evento_id     uuid,
    tenant_id     uuid,
    motivo        text        NOT NULL,
    registrado_en timestamptz NOT NULL
);
REVOKE UPDATE, DELETE ON plataforma.eventos_error FROM ${rol_app};
