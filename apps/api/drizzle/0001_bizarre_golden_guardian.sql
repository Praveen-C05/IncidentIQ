-- 1. Add nullable organization_id to the 5 tenant-owned child tables
ALTER TABLE "public"."environments" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "public"."incident_events" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "public"."rca_runs" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "public"."remediation_actions" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD COLUMN "organization_id" uuid;--> statement-breakpoint

-- 2. Relationship-aware backfills & explicit cross-tenant integrity assertions
UPDATE "public"."environments" AS e
SET "organization_id" = p."organization_id"
FROM "public"."projects" AS p
WHERE e."project_id" = p."id";--> statement-breakpoint

UPDATE "public"."service_dependencies" AS sd
SET "organization_id" = us."organization_id"
FROM "public"."services" AS us,
     "public"."services" AS ds
WHERE sd."upstream_service_id" = us."id"
  AND sd."downstream_service_id" = ds."id"
  AND us."organization_id" = ds."organization_id";--> statement-breakpoint

UPDATE "public"."incident_events" AS ie
SET "organization_id" = i."organization_id"
FROM "public"."incidents" AS i
WHERE ie."incident_id" = i."id";--> statement-breakpoint

UPDATE "public"."rca_runs" AS rr
SET "organization_id" = i."organization_id"
FROM "public"."incidents" AS i
WHERE rr."incident_id" = i."id";--> statement-breakpoint

UPDATE "public"."remediation_actions" AS ra
SET "organization_id" = i."organization_id"
FROM "public"."incidents" AS i
WHERE ra."incident_id" = i."id";--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "public"."environments" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'Backfill failed: environments contains rows without a valid project organization';
  END IF;
  IF EXISTS (SELECT 1 FROM "public"."service_dependencies" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'Backfill failed: service_dependencies contains cross-organization or orphaned edges';
  END IF;
  IF EXISTS (SELECT 1 FROM "public"."incident_events" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'Backfill failed: incident_events contains orphaned rows';
  END IF;
  IF EXISTS (SELECT 1 FROM "public"."rca_runs" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'Backfill failed: rca_runs contains orphaned rows';
  END IF;
  IF EXISTS (SELECT 1 FROM "public"."remediation_actions" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'Backfill failed: remediation_actions contains orphaned rows';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "public"."remediation_actions" ra
    JOIN "public"."rca_runs" rr ON rr."id" = ra."rca_run_id"
    WHERE ra."rca_run_id" IS NOT NULL
      AND (rr."organization_id" <> ra."organization_id" OR rr."incident_id" <> ra."incident_id")
  ) THEN
    RAISE EXCEPTION 'Integrity check failed: remediation_actions references an rca_run from a different incident or organization';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "public"."services" s
    JOIN "public"."projects" p ON p."id" = s."project_id"
    JOIN "public"."environments" e ON e."id" = s."environment_id"
    WHERE s."organization_id" <> p."organization_id"
       OR s."organization_id" <> e."organization_id"
       OR s."project_id" <> e."project_id"
  ) THEN
    RAISE EXCEPTION 'Integrity check failed: services references mismatched project, environment, or organization';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "public"."alert_rules" ar
    JOIN "public"."services" s ON s."id" = ar."service_id"
    WHERE ar."organization_id" <> s."organization_id"
  ) THEN
    RAISE EXCEPTION 'Integrity check failed: alert_rules references cross-organization service';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "public"."incidents" i
    JOIN "public"."services" s ON s."id" = i."primary_service_id"
    WHERE i."primary_service_id" IS NOT NULL
      AND i."organization_id" <> s."organization_id"
  ) THEN
    RAISE EXCEPTION 'Integrity check failed: incidents references cross-organization primary_service';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."projects" GROUP BY "organization_id", "slug" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: duplicate (organization_id, slug) in projects';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."environments" GROUP BY "project_id", "slug" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: duplicate (project_id, slug) in environments';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."services" GROUP BY "environment_id", "slug" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: duplicate (environment_id, slug) in services';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."incidents" GROUP BY "organization_id", "incident_number" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: duplicate (organization_id, incident_number) in incidents';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."service_dependencies" GROUP BY "upstream_service_id", "downstream_service_id" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: duplicate (upstream_service_id, downstream_service_id) in service_dependencies';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."service_dependencies" WHERE "upstream_service_id" = "downstream_service_id"
  ) THEN
    RAISE EXCEPTION 'Pre-check failed: self-loop detected in service_dependencies';
  END IF;
END
$$;--> statement-breakpoint

-- 3. Enforce NOT NULL + Organization FKs
ALTER TABLE "public"."environments" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."incident_events" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."rca_runs" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."remediation_actions" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint

ALTER TABLE "public"."environments" ADD CONSTRAINT "environments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."incident_events" ADD CONSTRAINT "incident_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."rca_runs" ADD CONSTRAINT "rca_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."remediation_actions" ADD CONSTRAINT "remediation_actions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD CONSTRAINT "service_dependencies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

-- 4. Unique constraints & checks MUST exist before composite FKs reference them
ALTER TABLE "public"."projects" ADD CONSTRAINT "projects_organization_id_id_unique" UNIQUE("organization_id","id");--> statement-breakpoint
ALTER TABLE "public"."projects" ADD CONSTRAINT "projects_organization_id_slug_unique" UNIQUE("organization_id","slug");--> statement-breakpoint
ALTER TABLE "public"."environments" ADD CONSTRAINT "environments_org_project_id_unique" UNIQUE("organization_id","project_id","id");--> statement-breakpoint
ALTER TABLE "public"."environments" ADD CONSTRAINT "environments_project_id_slug_unique" UNIQUE("project_id","slug");--> statement-breakpoint
ALTER TABLE "public"."services" ADD CONSTRAINT "services_organization_id_id_unique" UNIQUE("organization_id","id");--> statement-breakpoint
ALTER TABLE "public"."services" ADD CONSTRAINT "services_environment_id_slug_unique" UNIQUE("environment_id","slug");--> statement-breakpoint
ALTER TABLE "public"."incidents" ADD CONSTRAINT "incidents_organization_id_id_unique" UNIQUE("organization_id","id");--> statement-breakpoint
ALTER TABLE "public"."incidents" ADD CONSTRAINT "incidents_organization_id_incident_number_unique" UNIQUE("organization_id","incident_number");--> statement-breakpoint
ALTER TABLE "public"."rca_runs" ADD CONSTRAINT "rca_runs_org_incident_id_unique" UNIQUE("organization_id","incident_id","id");--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD CONSTRAINT "service_dependencies_upstream_downstream_unique" UNIQUE("upstream_service_id","downstream_service_id");--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD CONSTRAINT "service_dependencies_no_self_loop" CHECK ("service_dependencies"."upstream_service_id" <> "service_dependencies"."downstream_service_id");--> statement-breakpoint

-- 5. Composite foreign keys enforcing tenant + hierarchy integrity
ALTER TABLE "public"."environments" ADD CONSTRAINT "environments_org_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."services" ADD CONSTRAINT "services_org_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."services" ADD CONSTRAINT "services_org_project_env_fk" FOREIGN KEY ("organization_id","project_id","environment_id") REFERENCES "public"."environments"("organization_id","project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD CONSTRAINT "service_dependencies_org_upstream_fk" FOREIGN KEY ("organization_id","upstream_service_id") REFERENCES "public"."services"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."service_dependencies" ADD CONSTRAINT "service_dependencies_org_downstream_fk" FOREIGN KEY ("organization_id","downstream_service_id") REFERENCES "public"."services"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."alert_rules" ADD CONSTRAINT "alert_rules_org_service_fk" FOREIGN KEY ("organization_id","service_id") REFERENCES "public"."services"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."incidents" ADD CONSTRAINT "incidents_org_primary_service_fk" FOREIGN KEY ("organization_id","primary_service_id") REFERENCES "public"."services"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."incident_events" ADD CONSTRAINT "incident_events_org_incident_fk" FOREIGN KEY ("organization_id","incident_id") REFERENCES "public"."incidents"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."rca_runs" ADD CONSTRAINT "rca_runs_org_incident_fk" FOREIGN KEY ("organization_id","incident_id") REFERENCES "public"."incidents"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."remediation_actions" ADD CONSTRAINT "remediation_actions_org_incident_fk" FOREIGN KEY ("organization_id","incident_id") REFERENCES "public"."incidents"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public"."remediation_actions" ADD CONSTRAINT "remediation_actions_org_incident_rca_run_fk" FOREIGN KEY ("organization_id","incident_id","rca_run_id") REFERENCES "public"."rca_runs"("organization_id","incident_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

-- 6. Secondary & tenant query indexes
CREATE INDEX "alert_rules_org_service_enabled_idx" ON "public"."alert_rules" USING btree ("organization_id","service_id","is_enabled");--> statement-breakpoint
CREATE INDEX "audit_logs_org_created_idx" ON "public"."audit_logs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_org_resource_idx" ON "public"."audit_logs" USING btree ("organization_id","resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "environments_org_project_idx" ON "public"."environments" USING btree ("organization_id","project_id");--> statement-breakpoint
CREATE INDEX "incident_events_org_incident_ts_idx" ON "public"."incident_events" USING btree ("organization_id","incident_id","timestamp");--> statement-breakpoint
CREATE INDEX "incidents_org_status_sev_detected_idx" ON "public"."incidents" USING btree ("organization_id","status","severity","detected_at");--> statement-breakpoint
CREATE INDEX "organization_members_user_id_idx" ON "public"."organization_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "projects_organization_id_idx" ON "public"."projects" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "rca_runs_org_incident_started_idx" ON "public"."rca_runs" USING btree ("organization_id","incident_id","started_at");--> statement-breakpoint
CREATE INDEX "remediation_actions_org_incident_status_idx" ON "public"."remediation_actions" USING btree ("organization_id","incident_id","approval_status");--> statement-breakpoint
CREATE INDEX "service_dependencies_org_upstream_idx" ON "public"."service_dependencies" USING btree ("organization_id","upstream_service_id");--> statement-breakpoint
CREATE INDEX "service_dependencies_org_downstream_idx" ON "public"."service_dependencies" USING btree ("organization_id","downstream_service_id");--> statement-breakpoint
CREATE INDEX "services_org_proj_env_health_idx" ON "public"."services" USING btree ("organization_id","project_id","environment_id","health_status");--> statement-breakpoint

-- 7. Fail-closed tenant context helper & RLS policies (TO incidentiq_app)
CREATE OR REPLACE FUNCTION "public"."app_current_organization_id"()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN current_setting('app.current_organization_id', true) IS NULL
      OR btrim(current_setting('app.current_organization_id', true)) = ''
    THEN NULL
    WHEN btrim(current_setting('app.current_organization_id', true)) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN btrim(current_setting('app.current_organization_id', true))::uuid
    ELSE NULL
  END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION "public"."app_current_organization_id"() FROM PUBLIC;--> statement-breakpoint

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'projects',
    'environments',
    'services',
    'service_dependencies',
    'alert_rules',
    'incidents',
    'incident_events',
    'rca_runs',
    'remediation_actions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tbl);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO incidentiq_app USING (organization_id = public.app_current_organization_id())',
      tbl || '_tenant_select', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO incidentiq_app WITH CHECK (organization_id = public.app_current_organization_id())',
      tbl || '_tenant_insert', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO incidentiq_app USING (organization_id = public.app_current_organization_id()) WITH CHECK (organization_id = public.app_current_organization_id())',
      tbl || '_tenant_update', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO incidentiq_app USING (organization_id = public.app_current_organization_id())',
      tbl || '_tenant_delete', tbl
    );
  END LOOP;
END
$$;--> statement-breakpoint

ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "public"."audit_logs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY "audit_logs_tenant_select" ON "public"."audit_logs"
  FOR SELECT TO incidentiq_app
  USING ("organization_id" = "public"."app_current_organization_id"());--> statement-breakpoint

CREATE POLICY "audit_logs_tenant_insert" ON "public"."audit_logs"
  FOR INSERT TO incidentiq_app
  WITH CHECK ("organization_id" = "public"."app_current_organization_id"());
