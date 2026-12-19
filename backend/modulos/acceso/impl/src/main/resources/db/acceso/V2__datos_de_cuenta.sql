-- Paquete 02: datos de la cuenta. Van aparte de acceso.cuenta, que se lee sin contexto (por idp_sujeto), para
-- que solo los vea la propia cuenta: RLS forzado por app.cuenta_id.
CREATE TABLE acceso.cuenta_datos (
    cuenta_id              uuid        PRIMARY KEY REFERENCES acceso.cuenta (id),
    correo                 text        NOT NULL,
    correo_verificado_en   timestamptz NOT NULL,
    nombre                 text,
    apellidos              text,
    telefono               text,
    idioma                 text        NOT NULL DEFAULT 'es-ES'
                                       CHECK (idioma IN ('es-ES', 'ca-ES', 'ca-ES-valencia', 'eu-ES')),
    mayor_de_edad_en       timestamptz NOT NULL,
    condiciones_version    text        NOT NULL,
    condiciones_aceptadas_en timestamptz NOT NULL,
    version                bigint      NOT NULL DEFAULT 1,
    actualizada_en         timestamptz NOT NULL,
    CONSTRAINT correo_en_minusculas CHECK (correo = lower(correo))
);
CREATE INDEX cuenta_datos_correo ON acceso.cuenta_datos (correo);

ALTER TABLE acceso.cuenta_datos ENABLE ROW LEVEL SECURITY;
ALTER TABLE acceso.cuenta_datos FORCE ROW LEVEL SECURITY;
CREATE POLICY por_cuenta ON acceso.cuenta_datos
    USING (cuenta_id = nullif(current_setting('app.cuenta_id', true), '')::uuid)
    WITH CHECK (cuenta_id = nullif(current_setting('app.cuenta_id', true), '')::uuid);
