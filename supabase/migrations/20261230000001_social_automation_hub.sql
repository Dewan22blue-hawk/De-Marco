CREATE TABLE IF NOT EXISTS public.chatwoot_integrations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  base_url text NOT NULL,
  chatwoot_account_id integer NOT NULL CHECK (chatwoot_account_id > 0),
  api_token_encrypted text NOT NULL,
  webhook_secret_encrypted text NOT NULL,
  inbox_mappings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_auto_reply_enabled boolean NOT NULL DEFAULT false,
  ai_reply_mode text NOT NULL DEFAULT 'draft_note'
    CHECK (ai_reply_mode IN ('auto_send', 'draft_note')),
  default_brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'error')),
  last_verified_at timestamptz,
  last_error text,
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id)
);

ALTER TABLE public.social_accounts
  ADD COLUMN IF NOT EXISTS token_encrypted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provider_type text NOT NULL DEFAULT 'meta_direct'
    CHECK (provider_type IN ('meta_direct', 'chatwoot', 'n8n')),
  ADD COLUMN IF NOT EXISTS waba_id text,
  ADD COLUMN IF NOT EXISTS phone_number_id text,
  ADD COLUMN IF NOT EXISTS page_id text,
  ADD COLUMN IF NOT EXISTS ig_business_account_id text,
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error text;

REVOKE SELECT (access_token, refresh_token) ON public.social_accounts FROM authenticated, anon;
GRANT SELECT (
  id, organization_id, platform, account_id, account_name,
  status, expires_at, metadata, created_at, updated_at, created_by,
  token_encrypted, provider_type, waba_id, phone_number_id,
  page_id, ig_business_account_id, last_synced_at, last_error
) ON public.social_accounts TO authenticated;

CREATE INDEX IF NOT EXISTS idx_social_accounts_phone_number_id
  ON public.social_accounts (phone_number_id)
  WHERE phone_number_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_accounts_page_id
  ON public.social_accounts (page_id)
  WHERE page_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_accounts_ig_id
  ON public.social_accounts (ig_business_account_id)
  WHERE ig_business_account_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chatwoot_integrations_account_id
  ON public.chatwoot_integrations (chatwoot_account_id);

CREATE INDEX IF NOT EXISTS idx_chatwoot_integrations_brand
  ON public.chatwoot_integrations (default_brand_id)
  WHERE default_brand_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.automation_rules (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  channel content_platform NOT NULL,
  trigger_type text NOT NULL
    CHECK (trigger_type IN ('keyword_dm', 'comment_to_dm', 'inbound_ai_reply', 'scheduled_broadcast', 'lead_capture')),
  trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_type text NOT NULL
    CHECK (action_type IN ('send_reply', 'ai_brand_reply', 'send_wa_template', 'assign_chatwoot_label', 'handoff_human')),
  action_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 10 CHECK (priority >= 1 AND priority <= 1000),
  execution_count integer NOT NULL DEFAULT 0,
  last_triggered_at timestamptz,
  created_by uuid REFERENCES auth.users(id),
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_org_channel_active
  ON public.automation_rules (organization_id, channel, is_active, priority);

CREATE INDEX IF NOT EXISTS idx_automation_rules_brand
  ON public.automation_rules (brand_id)
  WHERE brand_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.automation_executions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.automation_rules(id) ON DELETE SET NULL,
  calendar_event_id uuid REFERENCES public.content_calendar(id) ON DELETE SET NULL,
  channel content_platform NOT NULL,
  direction text NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  provider text NOT NULL CHECK (provider IN ('meta_graph', 'whatsapp_cloud', 'chatwoot', 'n8n')),
  external_event_id text,
  status text NOT NULL CHECK (status IN ('pending', 'success', 'failed', 'skipped')),
  request_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  latency_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_automation_executions_idempotency
  ON public.automation_executions (organization_id, provider, external_event_id)
  WHERE external_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_automation_executions_org_created
  ON public.automation_executions (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_automation_executions_org_status
  ON public.automation_executions (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_automation_executions_rule
  ON public.automation_executions (rule_id)
  WHERE rule_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_automation_executions_calendar
  ON public.automation_executions (calendar_event_id)
  WHERE calendar_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  social_account_id uuid NOT NULL REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  meta_template_id text,
  name text NOT NULL,
  language text NOT NULL DEFAULT 'id',
  category text NOT NULL DEFAULT 'MARKETING'
    CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
  status text NOT NULL DEFAULT 'APPROVED'
    CHECK (status IN ('APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED')),
  components jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, social_account_id, name, language)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_org_status
  ON public.whatsapp_templates (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_account
  ON public.whatsapp_templates (social_account_id);

INSERT INTO public.permissions (code, name, module, description)
VALUES
  ('automation.read', 'Read social automations', 'automation', 'View social channels, Chatwoot bridge, automation rules, and execution logs'),
  ('automation.create', 'Create social automations', 'automation', 'Create social automation rules and trigger dispatches'),
  ('automation.update', 'Update social automations', 'automation', 'Update social channels, Chatwoot bridge, and automation rules'),
  ('automation.delete', 'Delete social automations', 'automation', 'Delete social automation rules and channel integrations')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  module = EXCLUDED.module,
  description = EXCLUDED.description;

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
        ARRAY['automation.read', 'automation.create', 'automation.update', 'automation.delete']
      );
    ELSIF role_record.role_name = 'marketing' THEN
      PERFORM private.grant_role_permissions(
        role_record.id,
        ARRAY['automation.read', 'automation.create', 'automation.update']
      );
    ELSIF role_record.role_name IN ('business_development', 'viewer', 'designer') THEN
      PERFORM private.grant_role_permissions(
        role_record.id,
        ARRAY['automation.read']
      );
    END IF;
  END LOOP;
END;
$$;

ALTER TABLE public.chatwoot_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

REVOKE SELECT (api_token_encrypted, webhook_secret_encrypted) ON public.chatwoot_integrations FROM authenticated, anon;
GRANT SELECT (
  id, organization_id, base_url, chatwoot_account_id, inbox_mappings,
  ai_auto_reply_enabled, ai_reply_mode, default_brand_id, status,
  last_verified_at, last_error, created_by, updated_by, created_at, updated_at
) ON public.chatwoot_integrations TO authenticated;

DROP POLICY IF EXISTS "Members can view chatwoot integrations" ON public.chatwoot_integrations;
DROP POLICY IF EXISTS "Admins can insert chatwoot integrations" ON public.chatwoot_integrations;
DROP POLICY IF EXISTS "Admins can update chatwoot integrations" ON public.chatwoot_integrations;
DROP POLICY IF EXISTS "Admins can delete chatwoot integrations" ON public.chatwoot_integrations;

CREATE POLICY "Members can view chatwoot integrations" ON public.chatwoot_integrations
  FOR SELECT TO authenticated
  USING (private.is_org_member(organization_id));

CREATE POLICY "Admins can insert chatwoot integrations" ON public.chatwoot_integrations
  FOR INSERT TO authenticated
  WITH CHECK (private.has_permission(organization_id, 'organizations.update'));

CREATE POLICY "Admins can update chatwoot integrations" ON public.chatwoot_integrations
  FOR UPDATE TO authenticated
  USING (private.has_permission(organization_id, 'organizations.update'))
  WITH CHECK (private.has_permission(organization_id, 'organizations.update'));

CREATE POLICY "Admins can delete chatwoot integrations" ON public.chatwoot_integrations
  FOR DELETE TO authenticated
  USING (private.has_permission(organization_id, 'organizations.update'));

DROP POLICY IF EXISTS "Members can view automation rules" ON public.automation_rules;
DROP POLICY IF EXISTS "Automation creators can insert rules" ON public.automation_rules;
DROP POLICY IF EXISTS "Automation editors can update rules" ON public.automation_rules;
DROP POLICY IF EXISTS "Automation admins can delete rules" ON public.automation_rules;

CREATE POLICY "Members can view automation rules" ON public.automation_rules
  FOR SELECT TO authenticated
  USING (private.is_org_member(organization_id));

CREATE POLICY "Automation creators can insert rules" ON public.automation_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    private.has_permission(organization_id, 'automation.create')
    OR private.has_permission(organization_id, 'campaigns.create')
  );

CREATE POLICY "Automation editors can update rules" ON public.automation_rules
  FOR UPDATE TO authenticated
  USING (
    private.has_permission(organization_id, 'automation.update')
    OR private.has_permission(organization_id, 'campaigns.update')
  )
  WITH CHECK (
    private.has_permission(organization_id, 'automation.update')
    OR private.has_permission(organization_id, 'campaigns.update')
  );

CREATE POLICY "Automation admins can delete rules" ON public.automation_rules
  FOR DELETE TO authenticated
  USING (
    private.has_permission(organization_id, 'automation.delete')
    OR private.has_permission(organization_id, 'organizations.update')
  );

DROP POLICY IF EXISTS "Members can view automation executions" ON public.automation_executions;
DROP POLICY IF EXISTS "Automation actors can insert executions" ON public.automation_executions;

CREATE POLICY "Members can view automation executions" ON public.automation_executions
  FOR SELECT TO authenticated
  USING (private.is_org_member(organization_id));

CREATE POLICY "Automation actors can insert executions" ON public.automation_executions
  FOR INSERT TO authenticated
  WITH CHECK (
    private.has_permission(organization_id, 'automation.create')
    OR private.has_permission(organization_id, 'contents.update')
  );

DROP POLICY IF EXISTS "Members can view whatsapp templates" ON public.whatsapp_templates;
DROP POLICY IF EXISTS "Admins can manage whatsapp templates" ON public.whatsapp_templates;

CREATE POLICY "Members can view whatsapp templates" ON public.whatsapp_templates
  FOR SELECT TO authenticated
  USING (private.is_org_member(organization_id));

CREATE POLICY "Admins can manage whatsapp templates" ON public.whatsapp_templates
  FOR ALL TO authenticated
  USING (
    private.has_permission(organization_id, 'automation.update')
    OR private.has_permission(organization_id, 'organizations.update')
  )
  WITH CHECK (
    private.has_permission(organization_id, 'automation.update')
    OR private.has_permission(organization_id, 'organizations.update')
  );
