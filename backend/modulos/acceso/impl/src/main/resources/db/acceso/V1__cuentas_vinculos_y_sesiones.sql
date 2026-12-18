-- Cuenta única en toda la plataforma (S1). Tabla sin grupo: solo identificadores. Los datos de contacto y la
-- aceptación de condiciones llegan con el paquete 02.
CREATE TABLE acceso.cuenta (
    id          uuid        PRIMARY KEY,
    idp_sujeto  text        NOT NULL UNIQUE,
    creada_en   timestamptz NOT NULL,
    borrada_en  timestamptz
);

-- Vínculo cuenta-persona: la persona es la ficha de un grupo (S1). Lleva tenant_id, pero se lee antes de
-- saber el grupo (para ofrecer los contextos), así que la protege también una política por app.cuenta_id.
CREATE TABLE acceso.cuenta_persona (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    cuenta_id  uuid        NOT NULL REFERENCES acceso.cuenta (id),
    persona_id uuid        NOT NULL,
    desde      timestamptz NOT NULL,
    hasta      timestamptz,
    CONSTRAINT vigencia CHECK (hasta IS NULL OR hasta > desde)
);
CREATE UNIQUE INDEX cuenta_persona_vigente ON acceso.cuenta_persona (tenant_id, persona_id) WHERE hasta IS NULL;
CREATE INDEX cuenta_persona_cuenta ON acceso.cuenta_persona (cuenta_id);

ALTER TABLE acceso.cuenta_persona ENABLE ROW LEVEL SECURITY;
ALTER TABLE acceso.cuenta_persona FORCE ROW LEVEL SECURITY;
-- La cuenta ve sus propios vínculos en cualquier grupo; dentro de un grupo se ven los de ese grupo.
-- Escribir, solo dentro del grupo activo.
CREATE POLICY por_cuenta_o_grupo ON acceso.cuenta_persona
    USING (cuenta_id = nullif(current_setting('app.cuenta_id', true), '')::uuid
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Sesión en servidor por sid (S2): de aquí sale el grupo activo, nunca de un parámetro de la petición.
-- Se lee antes de fijar el grupo: la protege una política por app.cuenta_id.
CREATE TABLE acceso.sesion (
    sid          text        PRIMARY KEY,
    cuenta_id    uuid        NOT NULL REFERENCES acceso.cuenta (id),
    tenant_id    uuid,
    creada_en    timestamptz NOT NULL,
    cambiada_en  timestamptz NOT NULL,
    cerrada_en   timestamptz
);
CREATE INDEX sesion_cuenta ON acceso.sesion (cuenta_id);

ALTER TABLE acceso.sesion ENABLE ROW LEVEL SECURITY;
ALTER TABLE acceso.sesion FORCE ROW LEVEL SECURITY;
CREATE POLICY por_cuenta ON acceso.sesion
    USING (cuenta_id = nullif(current_setting('app.cuenta_id', true), '')::uuid)
    WITH CHECK (cuenta_id = nullif(current_setting('app.cuenta_id', true), '')::uuid);
