-- Módulo grupo, paquete 00: lo mínimo para sembrar los dos grupos y probar el aislamiento.
-- Los paquetes 03 y 04 amplían estas tablas con migraciones nuevas.
--
-- Todas las tablas con datos de grupo llevan tenant_id, RLS forzado y referencias compuestas
-- (tenant_id, id) para que una fila nunca apunte a otra de otro grupo.

-- El grupo es el tenant. Tabla sin grupo (lista revisada).
CREATE TABLE grupo.grupo (
    id           uuid        PRIMARY KEY,
    nombre       text        NOT NULL,
    zona_horaria text        NOT NULL,
    provincia    text,
    creado_en    timestamptz NOT NULL
);

-- Seis secciones predefinidas con nombre configurable.
CREATE TABLE grupo.seccion (
    id        uuid    PRIMARY KEY,
    tenant_id uuid    NOT NULL REFERENCES grupo.grupo (id),
    tipo      text    NOT NULL CHECK (tipo IN ('ardillas', 'castores', 'manada', 'tropa', 'esculta', 'clan')),
    nombre    text    NOT NULL,
    edad_min  integer NOT NULL,
    edad_max  integer NOT NULL,
    UNIQUE (tenant_id, tipo),
    UNIQUE (tenant_id, id),
    CHECK (edad_min <= edad_max)
);
ALTER TABLE grupo.seccion ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.seccion FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.seccion
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE grupo.ronda (
    id        uuid PRIMARY KEY,
    tenant_id uuid NOT NULL REFERENCES grupo.grupo (id),
    nombre    text NOT NULL,
    desde     date NOT NULL,
    hasta     date NOT NULL,
    estado    text NOT NULL CHECK (estado IN ('preparacion', 'abierta', 'cerrada')),
    UNIQUE (tenant_id, id),
    CHECK (desde < hasta)
);
-- Una sola ronda abierta por grupo.
CREATE UNIQUE INDEX ronda_abierta ON grupo.ronda (tenant_id) WHERE estado = 'abierta';
ALTER TABLE grupo.ronda ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.ronda FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.ronda
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Ficha de persona del grupo (S1). Viaja al móvil: lleva version y borrado_en.
CREATE TABLE grupo.persona (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES grupo.grupo (id),
    nombre           text        NOT NULL,
    apellidos        text        NOT NULL,
    fecha_nacimiento date        NOT NULL,
    version          bigint      NOT NULL DEFAULT 1,
    creada_en        timestamptz NOT NULL,
    actualizada_en   timestamptz NOT NULL,
    borrado_en       timestamptz,
    UNIQUE (tenant_id, id)
);
ALTER TABLE grupo.persona ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.persona FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.persona
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Pertenencia a una sección en una ronda. Con vigencia: no se sobrescribe.
CREATE TABLE grupo.pertenencia (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    persona_id uuid        NOT NULL,
    seccion_id uuid        NOT NULL,
    ronda_id   uuid        NOT NULL,
    rol        text        NOT NULL CHECK (rol IN ('educando', 'scouter')),
    desde      timestamptz NOT NULL,
    hasta      timestamptz,
    FOREIGN KEY (tenant_id, persona_id) REFERENCES grupo.persona (tenant_id, id),
    FOREIGN KEY (tenant_id, seccion_id) REFERENCES grupo.seccion (tenant_id, id),
    FOREIGN KEY (tenant_id, ronda_id) REFERENCES grupo.ronda (tenant_id, id),
    CHECK (hasta IS NULL OR hasta > desde)
);
ALTER TABLE grupo.pertenencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.pertenencia FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.pertenencia
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Tutela: quién es tutor de quién. Los derechos concretos se conceden en permisos (OpenFGA); el
-- paquete 03 añade su gestión.
CREATE TABLE grupo.tutela (
    id          uuid        PRIMARY KEY,
    tenant_id   uuid        NOT NULL,
    tutor_id    uuid        NOT NULL,
    educando_id uuid        NOT NULL,
    desde       timestamptz NOT NULL,
    hasta       timestamptz,
    FOREIGN KEY (tenant_id, tutor_id) REFERENCES grupo.persona (tenant_id, id),
    FOREIGN KEY (tenant_id, educando_id) REFERENCES grupo.persona (tenant_id, id),
    CHECK (tutor_id <> educando_id),
    CHECK (hasta IS NULL OR hasta > desde)
);
CREATE UNIQUE INDEX tutela_vigente ON grupo.tutela (tenant_id, tutor_id, educando_id) WHERE hasta IS NULL;
ALTER TABLE grupo.tutela ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.tutela FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.tutela
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Cargos. En esta fase se cargan por semilla; su gestión queda fuera.
CREATE TABLE grupo.cargo (
    id         uuid        PRIMARY KEY,
    tenant_id  uuid        NOT NULL,
    persona_id uuid        NOT NULL,
    tipo       text        NOT NULL CHECK (tipo IN ('coordinacion-grupo', 'secretaria', 'tesoreria',
                                                   'coordinacion-seccion', 'scouter')),
    seccion_id uuid,
    desde      timestamptz NOT NULL,
    hasta      timestamptz,
    FOREIGN KEY (tenant_id, persona_id) REFERENCES grupo.persona (tenant_id, id),
    FOREIGN KEY (tenant_id, seccion_id) REFERENCES grupo.seccion (tenant_id, id),
    CHECK ((tipo IN ('coordinacion-seccion', 'scouter')) = (seccion_id IS NOT NULL)),
    CHECK (hasta IS NULL OR hasta > desde)
);
ALTER TABLE grupo.cargo ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.cargo FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.cargo
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
