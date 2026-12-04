-- IncidentIQ Runtime Least-Privilege Grants Script
-- Run as migration/database administrator (e.g., incidentiq_user) AFTER applying migration 0001.
-- Idempotent / rerun-safe: explicitly revokes BOTH table-level AND column-level privileges
-- before applying target grants, then runs fail-closed effective privilege assertions.
--
-- Security model:
--   1. `incidentiq_app` (DATABASE_URL): tenant-scoped domain tables + append-only audit_logs ONLY.
--      Holds ZERO effective privileges (table, column, inherited, or PUBLIC) on users, organizations,
--      organization_members, and drizzle.
--   2. `incidentiq_auth_reader` (NOLOGIN, inherited solely by `incidentiq_auth` / AUTH_DATABASE_URL):
--      Read-only SELECT on minimum public.users credential columns (incl. password_hash) for login.
--   3. `incidentiq_identity_access` (NOLOGIN, inherited solely by `incidentiq_identity` / IDENTITY_DATABASE_URL):
--      Column-scoped SELECT/INSERT on public.users (no SELECT on password_hash/updated_at; no INSERT on id/is_email_verified),
--      public.organizations, and public.organization_members for registration, login membership lookup, JWT validation, and /auth/me.
--
-- Example (PowerShell):
--   Get-Content infrastructure/postgres/grant-app-role.sql -Raw | docker exec -i incidentiq-postgres psql -U incidentiq_user -d incidentiq_db

\set ON_ERROR_STOP on

-- 1. Identity & membership tables: revoke table-level privileges first
REVOKE ALL ON TABLE public.users, public.organizations, public.organization_members
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

-- 2. Explicitly revoke ALL column-level privileges across every column of each identity table
--    (table-level REVOKE does not necessarily clear prior column-level ACL entries in pg_attribute.attacl)
REVOKE ALL (id, email, password_hash, full_name, is_email_verified, avatar_url, created_at, updated_at)
  ON TABLE public.users
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

REVOKE ALL (id, name, slug, plan, created_at, updated_at)
  ON TABLE public.organizations
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

REVOKE ALL (organization_id, user_id, role, created_at)
  ON TABLE public.organization_members
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

-- 3. incidentiq_auth_reader -> incidentiq_auth: credential-lookup columns ONLY
GRANT SELECT (id, email, password_hash, full_name, is_email_verified, avatar_url, created_at)
  ON TABLE public.users TO incidentiq_auth_reader;

-- 4. incidentiq_identity_access -> incidentiq_identity: narrow column-scoped identity/signup/membership access ONLY
GRANT SELECT (id, email, full_name, is_email_verified, avatar_url, created_at),
      INSERT (email, password_hash, full_name)
  ON TABLE public.users TO incidentiq_identity_access;

GRANT SELECT (id, name, slug, plan),
      INSERT (name, slug, plan)
  ON TABLE public.organizations TO incidentiq_identity_access;

GRANT SELECT (organization_id, user_id, role, created_at),
      INSERT (organization_id, user_id, role)
  ON TABLE public.organization_members TO incidentiq_identity_access;

-- 5. Tenant-owned domain tables (enforced by RLS TO incidentiq_app + composite FKs; withheld from auth/identity roles)
REVOKE ALL ON TABLE
  public.projects,
  public.environments,
  public.services,
  public.service_dependencies,
  public.alert_rules,
  public.incidents,
  public.incident_events,
  public.rca_runs,
  public.remediation_actions
FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.projects,
  public.environments,
  public.services,
  public.service_dependencies,
  public.alert_rules,
  public.incidents,
  public.incident_events,
  public.rca_runs,
  public.remediation_actions
TO incidentiq_app;

-- 6. Append-only audit logs (SELECT + INSERT for incidentiq_app; withheld from auth/identity roles)
REVOKE ALL ON TABLE public.audit_logs
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO incidentiq_app;

-- 7. RLS tenant context helper function (SECURITY INVOKER, zero table access)
REVOKE ALL ON FUNCTION public.app_current_organization_id()
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;
GRANT EXECUTE ON FUNCTION public.app_current_organization_id() TO incidentiq_app;

-- 8. Re-assert drizzle migration schema isolation
REVOKE ALL ON SCHEMA drizzle
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;
REVOKE ALL ON ALL TABLES IN SCHEMA drizzle
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA drizzle
  FROM PUBLIC, incidentiq_app, incidentiq_auth_reader, incidentiq_auth, incidentiq_identity_access, incidentiq_identity;

-- Verification 1: Table ownership and schema isolation
SELECT
  COUNT(*) FILTER (
    WHERE tableowner IN (
      'incidentiq_app', 'incidentiq_auth_reader', 'incidentiq_auth', 'incidentiq_identity_access', 'incidentiq_identity'
    )
  ) AS tables_owned_by_runtime_roles,
  has_schema_privilege('incidentiq_app', 'public', 'CREATE') AS app_can_create_in_public,
  has_schema_privilege('incidentiq_app', 'drizzle', 'USAGE') AS app_can_use_drizzle,
  has_schema_privilege('incidentiq_auth', 'drizzle', 'USAGE') AS auth_can_use_drizzle,
  has_schema_privilege('incidentiq_identity', 'drizzle', 'USAGE') AS identity_can_use_drizzle
FROM pg_tables
WHERE schemaname = 'public';

-- Verification 2: Effective column-by-column privilege matrix for all identity tables across runtime roles
SELECT
  t.table_name,
  a.attname AS column_name,
  r.rolname AS role_name,
  has_column_privilege(r.rolname, format('public.%I', t.table_name), a.attname, 'SELECT') AS can_select,
  has_column_privilege(r.rolname, format('public.%I', t.table_name), a.attname, 'INSERT') AS can_insert,
  has_column_privilege(r.rolname, format('public.%I', t.table_name), a.attname, 'UPDATE') AS can_update,
  has_column_privilege(r.rolname, format('public.%I', t.table_name), a.attname, 'REFERENCES') AS can_references
FROM (VALUES ('users'), ('organizations'), ('organization_members')) AS t(table_name)
JOIN pg_class c ON c.relname = t.table_name AND c.relnamespace = 'public'::regnamespace
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
CROSS JOIN (
  VALUES ('incidentiq_app'), ('incidentiq_auth'), ('incidentiq_identity')
) AS r(rolname)
ORDER BY t.table_name, a.attnum, r.rolname;

-- Verification 3: Custom functions inventory, ownership, and SECURITY DEFINER status
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  p.proowner::regrole AS function_owner,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.proname = 'app_current_organization_id' OR p.prosecdef)
ORDER BY p.proname;

-- Fail-closed post-grant effective privilege & membership assertions
DO $$
DECLARE
  owned_count integer;
  public_acl_count integer;
  unexpected_membership_count integer;
  expected_binding_count integer;
  secdef_count integer;
  rls_fn_secdef boolean;
  rls_fn_owner name;
  rec record;
  domain_tbl text;
  domain_tables text[] := ARRAY[
    'projects',
    'environments',
    'services',
    'service_dependencies',
    'alert_rules',
    'incidents',
    'incident_events',
    'rca_runs',
    'remediation_actions',
    'audit_logs'
  ];
BEGIN
  -- A. No tables owned by runtime or capability roles
  SELECT COUNT(*) INTO owned_count
  FROM pg_tables
  WHERE schemaname IN ('public', 'drizzle')
    AND tableowner IN (
      'incidentiq_app', 'incidentiq_auth_reader', 'incidentiq_auth', 'incidentiq_identity_access', 'incidentiq_identity'
    );

  IF owned_count > 0 THEN
    RAISE EXCEPTION 'Grant verification failed: % table(s) owned by runtime roles', owned_count;
  END IF;

  -- B. Verify zero PUBLIC table or column grants remain on any application table
  SELECT COUNT(*) INTO public_acl_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  WHERE n.nspname = 'public'
    AND c.relname = ANY (ARRAY['users', 'organizations', 'organization_members'] || domain_tables)
    AND (
      CASE
        WHEN cardinality(c.relacl) > 0 THEN EXISTS (SELECT 1 FROM aclexplode(c.relacl) x WHERE x.grantee = 0)
        ELSE false
      END
      OR CASE
        WHEN cardinality(a.attacl) > 0 THEN EXISTS (SELECT 1 FROM aclexplode(a.attacl) x WHERE x.grantee = 0)
        ELSE false
      END
    );

  IF public_acl_count > 0 THEN
    RAISE EXCEPTION 'Grant verification failed: found % PUBLIC table/column ACL grant(s) on application tables', public_acl_count;
  END IF;

  -- C. Verify bidirectional role memberships match ONLY the two intended capability bindings
  SELECT COUNT(*) INTO expected_binding_count
  FROM pg_auth_members am
  JOIN pg_roles granted_role ON granted_role.oid = am.roleid
  JOIN pg_roles member_role ON member_role.oid = am.member
  WHERE am.admin_option = false
    AND (
      (granted_role.rolname = 'incidentiq_auth_reader' AND member_role.rolname = 'incidentiq_auth')
      OR (granted_role.rolname = 'incidentiq_identity_access' AND member_role.rolname = 'incidentiq_identity')
    );

  SELECT COUNT(*) INTO unexpected_membership_count
  FROM pg_auth_members am
  JOIN pg_roles granted_role ON granted_role.oid = am.roleid
  JOIN pg_roles member_role ON member_role.oid = am.member
  WHERE (
      granted_role.rolname IN (
        'incidentiq_app', 'incidentiq_auth_reader', 'incidentiq_auth', 'incidentiq_identity_access', 'incidentiq_identity'
      )
      OR member_role.rolname IN (
        'incidentiq_app', 'incidentiq_auth_reader', 'incidentiq_auth', 'incidentiq_identity_access', 'incidentiq_identity'
      )
    )
    AND NOT (
      am.admin_option = false
      AND (
        (granted_role.rolname = 'incidentiq_auth_reader' AND member_role.rolname = 'incidentiq_auth')
        OR (granted_role.rolname = 'incidentiq_identity_access' AND member_role.rolname = 'incidentiq_identity')
      )
    );

  IF expected_binding_count <> 2 OR unexpected_membership_count > 0 THEN
    RAISE EXCEPTION 'Grant verification failed: invalid role memberships (expected=2 got=%, unexpected=%)',
      expected_binding_count, unexpected_membership_count;
  END IF;

  -- D. Verify incidentiq_app has ZERO effective table and column privileges on all 3 identity tables
  FOR rec IN
    SELECT t.table_name, a.attname AS column_name
    FROM (VALUES ('users'), ('organizations'), ('organization_members')) AS t(table_name)
    JOIN pg_class c ON c.relname = t.table_name AND c.relnamespace = 'public'::regnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    IF has_table_privilege('incidentiq_app', format('public.%I', rec.table_name), 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_app has table privilege on public.%', rec.table_name;
    END IF;
    IF has_column_privilege('incidentiq_app', format('public.%I', rec.table_name), rec.column_name, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_app has column privilege on public.%.%', rec.table_name, rec.column_name;
    END IF;
  END LOOP;

  -- E. Verify incidentiq_auth effective privileges: SELECT ONLY on 7 credential columns of users; nothing else
  FOR rec IN
    SELECT a.attname AS column_name
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relname = 'users' AND c.relnamespace = 'public'::regnamespace
  LOOP
    IF rec.column_name IN ('id', 'email', 'password_hash', 'full_name', 'is_email_verified', 'avatar_url', 'created_at') THEN
      IF NOT has_column_privilege('incidentiq_auth', 'public.users', rec.column_name, 'SELECT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_auth missing credential SELECT on users.%', rec.column_name;
      END IF;
    ELSE
      IF has_column_privilege('incidentiq_auth', 'public.users', rec.column_name, 'SELECT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_auth has unexpected SELECT on users.%', rec.column_name;
      END IF;
    END IF;
    IF has_column_privilege('incidentiq_auth', 'public.users', rec.column_name, 'INSERT, UPDATE, REFERENCES') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_auth has write/ref privilege on users.%', rec.column_name;
    END IF;
  END LOOP;

  IF has_table_privilege('incidentiq_auth', 'public.users', 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('incidentiq_auth', 'public.organizations', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('incidentiq_auth', 'public.organization_members', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
    RAISE EXCEPTION 'Grant verification failed: incidentiq_auth has unexpected identity table privilege';
  END IF;

  -- F. Verify incidentiq_identity exact column-level matrix across users, organizations, organization_members
  FOR rec IN
    SELECT a.attname AS column_name
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relname = 'users' AND c.relnamespace = 'public'::regnamespace
  LOOP
    IF rec.column_name IN ('id', 'email', 'full_name', 'is_email_verified', 'avatar_url', 'created_at') THEN
      IF NOT has_column_privilege('incidentiq_identity', 'public.users', rec.column_name, 'SELECT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing SELECT on users.%', rec.column_name;
      END IF;
    ELSIF has_column_privilege('incidentiq_identity', 'public.users', rec.column_name, 'SELECT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity must not SELECT users.%', rec.column_name;
    END IF;

    IF rec.column_name IN ('email', 'password_hash', 'full_name') THEN
      IF NOT has_column_privilege('incidentiq_identity', 'public.users', rec.column_name, 'INSERT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing INSERT on users.%', rec.column_name;
      END IF;
    ELSIF has_column_privilege('incidentiq_identity', 'public.users', rec.column_name, 'INSERT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity must not INSERT users.%', rec.column_name;
    END IF;

    IF has_column_privilege('incidentiq_identity', 'public.users', rec.column_name, 'UPDATE, REFERENCES') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity has unexpected UPDATE/REFERENCES on users.%', rec.column_name;
    END IF;
  END LOOP;

  FOR rec IN
    SELECT a.attname AS column_name
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relname = 'organizations' AND c.relnamespace = 'public'::regnamespace
  LOOP
    IF rec.column_name IN ('id', 'name', 'slug', 'plan') THEN
      IF NOT has_column_privilege('incidentiq_identity', 'public.organizations', rec.column_name, 'SELECT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing SELECT on organizations.%', rec.column_name;
      END IF;
    ELSIF has_column_privilege('incidentiq_identity', 'public.organizations', rec.column_name, 'SELECT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity must not SELECT organizations.%', rec.column_name;
    END IF;

    IF rec.column_name IN ('name', 'slug', 'plan') THEN
      IF NOT has_column_privilege('incidentiq_identity', 'public.organizations', rec.column_name, 'INSERT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing INSERT on organizations.%', rec.column_name;
      END IF;
    ELSIF has_column_privilege('incidentiq_identity', 'public.organizations', rec.column_name, 'INSERT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity must not INSERT organizations.%', rec.column_name;
    END IF;

    IF has_column_privilege('incidentiq_identity', 'public.organizations', rec.column_name, 'UPDATE, REFERENCES') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity has unexpected UPDATE/REFERENCES on organizations.%', rec.column_name;
    END IF;
  END LOOP;

  FOR rec IN
    SELECT a.attname AS column_name
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE c.relname = 'organization_members' AND c.relnamespace = 'public'::regnamespace
  LOOP
    IF NOT has_column_privilege('incidentiq_identity', 'public.organization_members', rec.column_name, 'SELECT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing SELECT on organization_members.%', rec.column_name;
    END IF;

    IF rec.column_name IN ('organization_id', 'user_id', 'role') THEN
      IF NOT has_column_privilege('incidentiq_identity', 'public.organization_members', rec.column_name, 'INSERT') THEN
        RAISE EXCEPTION 'Grant verification failed: incidentiq_identity missing INSERT on organization_members.%', rec.column_name;
      END IF;
    ELSIF has_column_privilege('incidentiq_identity', 'public.organization_members', rec.column_name, 'INSERT') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity must not INSERT organization_members.%', rec.column_name;
    END IF;

    IF has_column_privilege('incidentiq_identity', 'public.organization_members', rec.column_name, 'UPDATE, REFERENCES') THEN
      RAISE EXCEPTION 'Grant verification failed: incidentiq_identity has unexpected UPDATE/REFERENCES on organization_members.%', rec.column_name;
    END IF;
  END LOOP;

  IF has_table_privilege('incidentiq_identity', 'public.users', 'UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('incidentiq_identity', 'public.organizations', 'UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('incidentiq_identity', 'public.organization_members', 'UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
    RAISE EXCEPTION 'Grant verification failed: incidentiq_identity has unexpected DELETE/UPDATE/DDL privilege on identity tables';
  END IF;

  -- G. Verify neither auth nor identity roles can access any tenant-domain table or audit_logs
  FOREACH domain_tbl IN ARRAY domain_tables
  LOOP
    IF has_table_privilege('incidentiq_auth', format('public.%I', domain_tbl), 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_table_privilege('incidentiq_auth_reader', format('public.%I', domain_tbl), 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_table_privilege('incidentiq_identity', format('public.%I', domain_tbl), 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_table_privilege('incidentiq_identity_access', format('public.%I', domain_tbl), 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
      RAISE EXCEPTION 'Grant verification failed: auth/identity role has privilege on tenant table public.%', domain_tbl;
    END IF;
  END LOOP;

  -- H. Verify zero SECURITY DEFINER functions and valid ownership on app_current_organization_id()
  SELECT COUNT(*) INTO secdef_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true;

  IF secdef_count > 0 THEN
    RAISE EXCEPTION 'Grant verification failed: unexpected SECURITY DEFINER function(s) found in public schema';
  END IF;

  SELECT p.prosecdef, r.rolname
  INTO rls_fn_secdef, rls_fn_owner
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_roles r ON r.oid = p.proowner
  WHERE n.nspname = 'public'
    AND p.proname = 'app_current_organization_id';

  IF rls_fn_owner IS NULL
     OR rls_fn_owner IN (
       'incidentiq_app', 'incidentiq_auth_reader', 'incidentiq_auth', 'incidentiq_identity_access', 'incidentiq_identity'
     )
     OR rls_fn_secdef IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Grant verification failed: invalid app_current_organization_id() ownership or SECURITY DEFINER flag';
  END IF;
END
$$;
