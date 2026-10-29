-- Add background columns to designs table
ALTER TABLE public.designs
  ADD COLUMN IF NOT EXISTS background_asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS background_color text NOT NULL DEFAULT '#ffffff',
  ADD COLUMN IF NOT EXISTS background_fit text NOT NULL DEFAULT 'cover'
    CHECK (background_fit IN ('cover','contain','fill','none'));

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_designs_background_asset_id
  ON public.designs(background_asset_id);

-- Add comments for documentation
COMMENT ON COLUMN public.designs.background_asset_id IS 'Asset ID for the canvas background image';
COMMENT ON COLUMN public.designs.background_color IS 'Solid background color for the canvas';
COMMENT ON COLUMN public.designs.background_fit IS 'How the background image should fit the canvas';
