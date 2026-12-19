-- Módulo grupo, paquete 04: encontrar un grupo, pedir plaza y decidir.
--
-- «Encontrar no es entrar»: la ficha pública es una proyección aparte con solo los campos públicos, y las
-- solicitudes viven en el grupo con RLS. Lo único sin grupo son índices con identificadores (S41, S42).

-- Ajustes del grupo. verificado lo pone mikraal (a mano con los pilotos), nunca el propio grupo.
ALTER TABLE grupo.grupo
    ADD COLUMN municipio     text,
    ADD COLUMN verificado    boolean NOT NULL DEFAULT false,
    ADD COLUMN visibilidad   text    NOT NULL DEFAULT 'solo_enlace' CHECK (visibilidad IN ('solo_enlace', 'buscable')),
    ADD COLUMN plazo_abierto boolean NOT NULL DEFAULT false;

-- Tope de plazas por sección (sin valor: sin tope). Se puede superar con confirmación expresa.
ALTER TABLE grupo.seccion ADD COLUMN tope integer CHECK (tope >= 0);

-- Proyección pública: lo que ve cualquiera con el correo verificado. Sin RLS (lista revisada). Nada de
-- direcciones, horarios, scouters, número de educandos, plazas ni actividades. La rehace el módulo en la misma
-- transacción que cambia los ajustes, las secciones o la ronda.
CREATE TABLE grupo.ficha_publica (
    grupo_id       uuid        PRIMARY KEY REFERENCES grupo.grupo (id),
    nombre         text        NOT NULL,
    municipio      text        NOT NULL,
    texto_busqueda text        NOT NULL,
    verificado     boolean     NOT NULL,
    buscable       boolean     NOT NULL,
    plazo_abierto  boolean     NOT NULL,
    ronda_nombre   text,
    ronda_inicio   date,
    secciones      jsonb       NOT NULL,
    actualizada_en timestamptz NOT NULL
);
CREATE INDEX ficha_publica_busqueda ON grupo.ficha_publica (texto_busqueda) WHERE buscable;

-- Enlace (y QR) del grupo. El código es aleatorio (128 bits); renovarlo revoca el anterior. Sin RLS: se
-- resuelve antes de saber el grupo.
CREATE TABLE grupo.enlace_grupo (
    codigo      text        PRIMARY KEY CHECK (length(codigo) BETWEEN 16 AND 64),
    grupo_id    uuid        NOT NULL REFERENCES grupo.grupo (id),
    creado_en   timestamptz NOT NULL,
    revocado_en timestamptz
);
CREATE UNIQUE INDEX enlace_grupo_vigente ON grupo.enlace_grupo (grupo_id) WHERE revocado_en IS NULL;

-- Solicitud de inscripción: máquina de estados en tabla (borrador → enviada → admitida; en_espera,
-- rechazada, retirada). Los datos los rellena la familia; la nota interna es solo del kraal.
CREATE TABLE grupo.solicitud_inscripcion (
    id                  uuid        PRIMARY KEY,
    tenant_id           uuid        NOT NULL REFERENCES grupo.grupo (id),
    cuenta_id           uuid        NOT NULL,
    correo_solicitante  text        NOT NULL,
    para                text        NOT NULL CHECK (para IN ('hijo', 'mi')),
    estado              text        NOT NULL CHECK (estado IN ('borrador', 'enviada', 'en_espera', 'admitida', 'rechazada', 'retirada')),
    ronda_id            uuid,
    nombre              text,
    apellidos           text,
    fecha_nacimiento    date,
    hermanos            text,
    seccion_id          uuid,
    tutores             jsonb       NOT NULL DEFAULT '[]',
    contacto_emergencia jsonb,
    correo_educando     text,
    mensaje_familia     text,
    nota_interna        text,
    educando_id         uuid,
    creada_en           timestamptz NOT NULL,
    enviada_en          timestamptz,
    en_espera_desde     timestamptz,
    resuelta_en         timestamptz,
    resuelta_por        uuid,
    version             bigint      NOT NULL DEFAULT 1,
    actualizada_en      timestamptz NOT NULL,
    UNIQUE (tenant_id, id),
    FOREIGN KEY (tenant_id, ronda_id) REFERENCES grupo.ronda (tenant_id, id),
    FOREIGN KEY (tenant_id, seccion_id) REFERENCES grupo.seccion (tenant_id, id),
    FOREIGN KEY (tenant_id, educando_id) REFERENCES grupo.persona (tenant_id, id),
    CHECK ((estado = 'admitida') = (educando_id IS NOT NULL)),
    CHECK (estado = 'borrador' OR enviada_en IS NOT NULL),
    CHECK (estado NOT IN ('admitida', 'rechazada', 'retirada') OR resuelta_en IS NOT NULL)
);
CREATE INDEX solicitud_inscripcion_bandeja ON grupo.solicitud_inscripcion (tenant_id, estado, enviada_en);
CREATE INDEX solicitud_inscripcion_duplicados ON grupo.solicitud_inscripcion (tenant_id, lower(nombre), fecha_nacimiento);
ALTER TABLE grupo.solicitud_inscripcion ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.solicitud_inscripcion FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.solicitud_inscripcion
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Índice de las solicitudes de cada cuenta, en cualquier grupo: la familia aún no pertenece al grupo y el
-- servidor tiene que saber dónde está cada una (S41). Solo identificadores. Sin RLS (lista revisada).
CREATE TABLE grupo.buzon_solicitudes (
    solicitud_id uuid        PRIMARY KEY,
    tenant_id    uuid        NOT NULL,
    cuenta_id    uuid        NOT NULL,
    abierta      boolean     NOT NULL,
    creada_en    timestamptz NOT NULL
);
CREATE INDEX buzon_solicitudes_cuenta ON grupo.buzon_solicitudes (cuenta_id, creada_en);

-- «Ya estoy en este grupo». descartada: de una cuenta bloqueada; no se enseña a la secretaría.
CREATE TABLE grupo.peticion_vinculo (
    id               uuid        PRIMARY KEY,
    tenant_id        uuid        NOT NULL REFERENCES grupo.grupo (id),
    cuenta_id        uuid        NOT NULL,
    nombre           text        NOT NULL,
    apellidos        text        NOT NULL,
    fecha_nacimiento date        NOT NULL,
    descartada       boolean     NOT NULL DEFAULT false,
    creada_en        timestamptz NOT NULL,
    atendida_en      timestamptz,
    atendida_por     uuid,
    UNIQUE (tenant_id, id)
);
ALTER TABLE grupo.peticion_vinculo ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.peticion_vinculo FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.peticion_vinculo
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Para el límite diario de peticiones de vínculo por cuenta, en cualquier grupo. Solo identificadores.
CREATE TABLE grupo.buzon_peticiones (
    peticion_id uuid        PRIMARY KEY,
    cuenta_id   uuid        NOT NULL,
    creada_en   timestamptz NOT NULL
);
CREATE INDEX buzon_peticiones_cuenta ON grupo.buzon_peticiones (cuenta_id, creada_en);

-- «Bloquear a esta cuenta» (coordinación de grupo).
CREATE TABLE grupo.bloqueo_cuenta (
    tenant_id       uuid        NOT NULL REFERENCES grupo.grupo (id),
    cuenta_id       uuid        NOT NULL,
    desde           timestamptz NOT NULL,
    actor_cuenta_id uuid        NOT NULL,
    PRIMARY KEY (tenant_id, cuenta_id)
);
ALTER TABLE grupo.bloqueo_cuenta ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo.bloqueo_cuenta FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_grupo ON grupo.bloqueo_cuenta
    USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
