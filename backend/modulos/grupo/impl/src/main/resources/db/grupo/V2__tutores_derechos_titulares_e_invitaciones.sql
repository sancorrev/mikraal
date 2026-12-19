-- Módulo grupo, paquete 03: tutores con sus derechos, titulares mayores de edad e invitaciones.
-- Lo que tiene vigencia (derechos, titularidad) lleva desde/hasta y no se sobrescribe: cada cambio cierra la
-- fila vigente y abre otra, y así queda el historial (quién, cuándo, antes, después y motivo).

-- La fecha de nacimiento es obligatoria para un educando, no para un tutor dado de alta a mano.
ALTER TABLE grupo.persona ALTER COLUMN fecha_nacimiento DROP NOT NULL;

ALTER TABLE grupo.tutela ADD COLUMN parentesco text;
ALTER TABLE grupo.tutela ADD COLUMN orden_contacto integer CHECK (orden_contacto > 0);
ALTER TABLE grupo.tutela ADD CONSTRAINT tutela_tenant_id UNIQUE (tenant_id, id);

-- Derechos de un tutor sobre un educando. origen: alta (al crear la tutela), coordinacion (según la custodia)
-- o titular (el propio educando mayor de edad, que desde entonces decide él).
CREATE TABLE grupo.derechos_tutor (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
    tutela_id       uuid        NOT NULL,
    derechos        text[]      NOT NULL CHECK (derechos <@ ARRAY['ver', 'documentar', 'firmar', 'pagar', 'avisos', 'recoger']),
    origen          text        NOT NULL CHECK (origen IN ('alta', 'coordinacion', 'titular')),
    motivo          text,
    actor_cuenta_id uuid,
    desde           timestamptz NOT NULL,
    hasta           timestamptz,
    FOREIGN KEY (tenant_id, tutela_id) REFERENCES grupo.tutela (tenant_id, id),
    CHECK (hasta IS NULL OR hasta >= desde),
    CHECK (origen = 'alta' OR actor_cuenta_id IS NOT NULL),
    CHECK (origen <> 'coordinacion' OR motivo IS NOT NULL)
);
CREATE UNIQUE INDEX derechos_tutor_vigentes ON grupo.derechos_tutor (tenant_id, tutela_id) WHERE hasta IS NULL;
ALTER TABLE grupo.derechos_tutor ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.derechos_tutor FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.derechos_tutor
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Una cuenta es titular de su propia ficha de educando desde que cumple 18 años y acepta su invitación.
CREATE TABLE grupo.titularidad (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    persona_id uuid        NOT NULL,
    cuenta_id  uuid        NOT NULL,
    desde      timestamptz NOT NULL,
    hasta      timestamptz,
    FOREIGN KEY (tenant_id, persona_id) REFERENCES grupo.persona (tenant_id, id),
    CHECK (hasta IS NULL OR hasta > desde)
);
CREATE UNIQUE INDEX titularidad_vigente ON grupo.titularidad (tenant_id, persona_id) WHERE hasta IS NULL;
ALTER TABLE grupo.titularidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.titularidad FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.titularidad
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Invitación de un solo uso a un tutor (tipo tutor) o a un educando mayor de edad (tipo titular).
CREATE TABLE grupo.invitacion (
    id              uuid        PRIMARY KEY,
    tenant_id       uuid        NOT NULL,
    persona_id      uuid        NOT NULL,
    tipo            text        NOT NULL CHECK (tipo IN ('tutor', 'titular')),
    correo          text        NOT NULL CHECK (correo = lower(correo)),
    estado          text        NOT NULL CHECK (estado IN ('enviada', 'aceptada', 'caducada', 'anulada', 'rechazada')),
    creada_en       timestamptz NOT NULL,
    caduca_en       timestamptz NOT NULL,
    resuelta_en     timestamptz,
    cuenta_id       uuid,
    actor_cuenta_id uuid        NOT NULL,
    FOREIGN KEY (tenant_id, persona_id) REFERENCES grupo.persona (tenant_id, id),
    CHECK (caduca_en > creada_en),
    CHECK ((estado = 'aceptada') = (cuenta_id IS NOT NULL))
);
CREATE UNIQUE INDEX invitacion_pendiente ON grupo.invitacion (tenant_id, persona_id) WHERE estado = 'enviada';
CREATE INDEX invitacion_correo ON grupo.invitacion (correo) WHERE estado = 'enviada';
ALTER TABLE grupo.invitacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.invitacion FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.invitacion
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Buzón de invitaciones (S33): para que una cuenta encuentre las suyas antes de estar en el grupo, por el hash
-- SHA-256 de su correo verificado (que sale del token, nunca de la petición), o por el id que recibió en el enlace.
-- Sin RLS y en la lista de tablas sin grupo: solo ids y el hash, ni correo ni nombres. Todo lo demás se lee ya
-- dentro del grupo de la invitación, con RLS.
CREATE TABLE grupo.buzon_invitaciones (
    invitacion_id uuid  PRIMARY KEY,
    tenant_id     uuid  NOT NULL,
    correo_sha256 bytea NOT NULL CHECK (length(correo_sha256) = 32)
);
CREATE INDEX buzon_invitaciones_correo ON grupo.buzon_invitaciones (correo_sha256);

-- Educandos que ya han cumplido 18 años y cuyo evento se publicó: una sola vez por persona.
CREATE TABLE grupo.mayoria_alcanzada (
    tenant_id    uuid        NOT NULL,
    persona_id   uuid        NOT NULL,
    alcanzada_en timestamptz NOT NULL,
    PRIMARY KEY (tenant_id, persona_id),
    FOREIGN KEY (tenant_id, persona_id) REFERENCES grupo.persona (tenant_id, id)
);
ALTER TABLE grupo.mayoria_alcanzada ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.mayoria_alcanzada FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.mayoria_alcanzada
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
