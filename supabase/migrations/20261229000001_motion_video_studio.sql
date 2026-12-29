-- =========================================================================
-- DERALY MOTION VIDEO STUDIO (REMOTION) — PHASE 1 MIGRATION
-- =========================================================================
-- Tables:
--   1. public.video_projects
--   2. public.video_project_versions
-- RBAC:
--   videos.read, videos.create, videos.update, videos.delete
-- RLS:
--   Multi-tenant isolation enforced via private.has_permission()
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.video_projects (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  content_id uuid REFERENCES public.contents(id) ON DELETE SET NULL,
  title text NOT NULL,
  status design_status NOT NULL DEFAULT 'draft',
  aspect_ratio text NOT NULL DEFAULT '9:16'
    CHECK (aspect_ratio IN ('9:16', '16:9', '1:1', '4:5')),
  width integer NOT NULL DEFAULT 1080
    CHECK (width >= 360 AND width <= 2160),
  height integer NOT NULL DEFAULT 1920
    CHECK (height >= 360 AND height <= 2160),
  fps integer NOT NULL DEFAULT 30
    CHECK (fps >= 15 AND fps <= 60),
  duration_seconds numeric(8,2) NOT NULL DEFAULT 25
    CHECK (duration_seconds > 0),
  document_json jsonb NOT NULL,
  scene_briefs_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  thumbnail_asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  rendered_asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  current_version integer NOT NULL DEFAULT 1
    CHECK (current_version >= 1),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  updated_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.video_project_versions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  video_project_id uuid NOT NULL REFERENCES public.video_projects(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 1),
  change_note text,
  document_snapshot jsonb NOT NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (video_project_id, version)
);

-- Performance indexes (FKs + common dashboard filters)
CREATE INDEX IF NOT EXISTS idx_video_projects_org_created
  ON public.video_projects (organization_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_video_projects_org_status
  ON public.video_projects (organization_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_video_projects_campaign
  ON public.video_projects (campaign_id)
  WHERE campaign_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_video_projects_content
  ON public.video_projects (content_id)
  WHERE content_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_video_projects_brand
  ON public.video_projects (brand_id)
  WHERE brand_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_video_project_versions_proj_ver
  ON public.video_project_versions (video_project_id, version DESC);

-- RBAC permissions for Motion Video Studio
INSERT INTO public.permissions (code, name, module, description)
VALUES
  ('videos.read', 'Read video projects', 'videos', 'View organization motion video projects'),
  ('videos.create', 'Create video projects', 'videos', 'Create organization motion video projects'),
  ('videos.update', 'Update video projects', 'videos', 'Update organization motion video projects'),
  ('videos.delete', 'Delete video projects', 'videos', 'Delete organization motion video projects')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  module = EXCLUDED.module,
  description = EXCLUDED.description;

-- Grant permissions to existing roles across all active organizations
DO $$
DECLARE
  role_record record;
BEGIN
  FOR role_record IN
    SELECT id, lower(name) AS role_name
    FROM public.roles
  LOOP
    IF role_record.role_name IN ('owner', 'admin') THEN
      PERFORM private.grant_role_permissions(
        role_record.id,
        ARRAY['videos.read', 'videos.create', 'videos.update', 'videos.delete']
      );
    ELSIF role_record.role_name IN ('marketing', 'designer') THEN
      PERFORM private.grant_role_permissions(
        role_record.id,
        ARRAY['videos.read', 'videos.create', 'videos.update']
      );
    ELSIF role_record.role_name = 'viewer' THEN
      PERFORM private.grant_role_permissions(
        role_record.id,
        ARRAY['videos.read']
      );
    END IF;
  END LOOP;
END;
$$;

-- Enable RLS
ALTER TABLE public.video_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_project_versions ENABLE ROW LEVEL SECURITY;

-- video_projects policies
DROP POLICY IF EXISTS "Members can view video projects" ON public.video_projects;
DROP POLICY IF EXISTS "Video creators can create" ON public.video_projects;
DROP POLICY IF EXISTS "Video editors can update" ON public.video_projects;
DROP POLICY IF EXISTS "Video owners can delete" ON public.video_projects;

CREATE POLICY "Members can view video projects" ON public.video_projects
  FOR SELECT TO authenticated
  USING (private.has_permission(organization_id, 'videos.read'));

CREATE POLICY "Video creators can create" ON public.video_projects
  FOR INSERT TO authenticated
  WITH CHECK (private.has_permission(organization_id, 'videos.create'));

CREATE POLICY "Video editors can update" ON public.video_projects
  FOR UPDATE TO authenticated
  USING (private.has_permission(organization_id, 'videos.update'))
  WITH CHECK (private.has_permission(organization_id, 'videos.update'));

CREATE POLICY "Video owners can delete" ON public.video_projects
  FOR DELETE TO authenticated
  USING (private.has_permission(organization_id, 'videos.delete'));

-- video_project_versions policies
DROP POLICY IF EXISTS "Members can view video project versions" ON public.video_project_versions;
DROP POLICY IF EXISTS "Video creators can create versions" ON public.video_project_versions;
DROP POLICY IF EXISTS "Video editors can update versions" ON public.video_project_versions;
DROP POLICY IF EXISTS "Video owners can delete versions" ON public.video_project_versions;

CREATE POLICY "Members can view video project versions" ON public.video_project_versions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.video_projects vp
    WHERE vp.id = video_project_versions.video_project_id
      AND private.has_permission(vp.organization_id, 'videos.read')
  ));

CREATE POLICY "Video creators can create versions" ON public.video_project_versions
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.video_projects vp
    WHERE vp.id = video_project_versions.video_project_id
      AND private.has_permission(vp.organization_id, 'videos.create')
  ));

CREATE POLICY "Video editors can update versions" ON public.video_project_versions
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.video_projects vp
    WHERE vp.id = video_project_versions.video_project_id
      AND private.has_permission(vp.organization_id, 'videos.update')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.video_projects vp
    WHERE vp.id = video_project_versions.video_project_id
      AND private.has_permission(vp.organization_id, 'videos.update')
  ));

CREATE POLICY "Video owners can delete versions" ON public.video_project_versions
  FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.video_projects vp
    WHERE vp.id = video_project_versions.video_project_id
      AND private.has_permission(vp.organization_id, 'videos.delete')
  ));
