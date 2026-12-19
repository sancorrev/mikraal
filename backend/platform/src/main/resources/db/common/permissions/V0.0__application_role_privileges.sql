-- Common to all modules. The application role uses the schema and its tables, but creates and alters nothing:
-- only the owner role does that, from the migrations.
GRANT USAGE ON SCHEMA ${schema} TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA ${schema} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app_role};
ALTER DEFAULT PRIVILEGES IN SCHEMA ${schema} GRANT USAGE, SELECT ON SEQUENCES TO ${app_role};
