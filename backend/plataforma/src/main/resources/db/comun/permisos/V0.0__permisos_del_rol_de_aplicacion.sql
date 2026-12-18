-- Común a todos los módulos. El rol de aplicación usa el esquema y sus tablas, pero no crea ni altera nada:
-- eso solo lo hace el rol dueño desde las migraciones.
GRANT USAGE ON SCHEMA ${esquema} TO ${rol_app};
ALTER DEFAULT PRIVILEGES IN SCHEMA ${esquema} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${rol_app};
ALTER DEFAULT PRIVILEGES IN SCHEMA ${esquema} GRANT USAGE, SELECT ON SEQUENCES TO ${rol_app};
