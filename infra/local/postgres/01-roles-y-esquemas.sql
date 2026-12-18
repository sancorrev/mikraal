-- Roles y esquemas de mikraal. SOLO para local y tests: las contraseñas son de desarrollo
-- y no valen fuera de esta máquina. En producción los roles los crea la infraestructura.
--
-- Por módulo: un esquema y dos roles.
--   <m>_dueno  dueño de las tablas; solo lo usan las migraciones.
--   <m>_app    el de la aplicación. Sin BYPASSRLS: le aplica RLS siempre.
-- Ninguno es superusuario. Se puede ejecutar más de una vez y en varias bases de datos.
DO $$
DECLARE
  m text;
BEGIN
  FOREACH m IN ARRAY ARRAY['plataforma', 'acceso', 'grupo', 'tesoreria', 'actividades'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = m || '_dueno') THEN
      EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
                     m || '_dueno', m || '_dueno');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = m || '_app') THEN
      EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
                     m || '_app', m || '_app');
    END IF;
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I AUTHORIZATION %I', m, m || '_dueno');
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC', m);
  END LOOP;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
