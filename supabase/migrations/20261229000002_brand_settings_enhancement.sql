ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS short_name text,
  ADD COLUMN IF NOT EXISTS secondary_logo_asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tagline_logo_asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hide_right_header_logo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS instagram text,
  ADD COLUMN IF NOT EXISTS tiktok text,
  ADD COLUMN IF NOT EXISTS facebook text,
  ADD COLUMN IF NOT EXISTS whatsapp text,
  ADD COLUMN IF NOT EXISTS default_background_id text,
  ADD COLUMN IF NOT EXISTS custom_backgrounds jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_brands_org_default
  ON public.brands (organization_id, is_default)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_brands_secondary_logo
  ON public.brands (secondary_logo_asset_id)
  WHERE secondary_logo_asset_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_brands_tagline_logo
  ON public.brands (tagline_logo_asset_id)
  WHERE tagline_logo_asset_id IS NOT NULL;
