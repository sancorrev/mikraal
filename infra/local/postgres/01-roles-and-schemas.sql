-- mikraal roles and schemas. ONLY for local and tests: the passwords are for development
-- and are worthless outside this machine. In production the infrastructure creates the roles.
--
-- Per module: a schema and two roles.
--   <m>_owner  owner of the tables; only the migrations use it.
--   <m>_app    the application's. Without BYPASSRLS: RLS always applies to it.
-- None is a superuser. It can run more than once and in several databases.
DO $$
DECLARE
  m text;
BEGIN
  FOREACH m IN ARRAY ARRAY['platform', 'access', 'groups', 'treasury', 'activities'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = m || '_owner') THEN
      EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
                     m || '_owner', m || '_owner');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = m || '_app') THEN
      EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
                     m || '_app', m || '_app');
    END IF;
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I AUTHORIZATION %I', m, m || '_owner');
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC', m);
  END LOOP;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
