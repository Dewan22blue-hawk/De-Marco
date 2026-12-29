import { z } from "zod";

export const brandColorSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Color name is required"),
  hex_code: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid hex code"),
  role: z.string().min(1, "Role is required"),
  sort_order: z.number().int().default(0),
});

export const brandFontSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Font name is required"),
  role: z.string().min(1, "Role is required"),
  font_family: z.string().min(1, "Font family is required"),
  font_asset_id: z.string().optional().nullable(),
  weights: z.array(z.string()).optional(),
  is_active: z.boolean().default(true),
});

export const brandCustomBackgroundSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  kind: z.literal("uploaded").default("uploaded"),
  assetId: z.string().uuid(),
  overlayColor: z
    .string()
    .regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .default("#0F172A"),
  overlayOpacity: z.number().min(0).max(0.9).default(0.45),
  textTone: z.enum(["auto", "light", "dark"]).default("auto"),
});

export const brandKitSchema = z.object({
  id: z.string().optional(),
  organization_id: z.string(),
  name: z.string().min(1, "Brand name is required"),
  short_name: z.string().max(12).optional().nullable(),
  slug: z.string().min(1, "Slug is required"),
  tagline: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  tone_of_voice: z.array(z.string()).optional(),
  forbidden_words: z.array(z.string()).optional(),
  preferred_cta: z.string().optional().nullable(),
  is_default: z.boolean().default(false),
  logo_asset_id: z.string().optional().nullable(),
  secondary_logo_asset_id: z.string().optional().nullable(),
  tagline_logo_asset_id: z.string().optional().nullable(),
  hide_right_header_logo: z.boolean().default(false),
  website: z.string().max(120).optional().nullable(),
  instagram: z.string().max(80).optional().nullable(),
  tiktok: z.string().max(80).optional().nullable(),
  facebook: z.string().max(80).optional().nullable(),
  whatsapp: z.string().max(40).optional().nullable(),
  default_background_id: z.string().max(80).optional().nullable(),
  custom_backgrounds: z.array(brandCustomBackgroundSchema).optional().default([]),
  colors: z.array(brandColorSchema).optional(),
  fonts: z.array(brandFontSchema).optional(),
});

export const brandRebrandOutputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  short_name: z.string().trim().min(1).max(12),
  tagline: z.string().trim().max(100),
  description: z.string().trim().max(300).optional(),
  preferred_cta: z.string().trim().max(60).optional(),
  primary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  secondary_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accent_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  heading_font: z.string().trim().min(1).max(60),
  body_font: z.string().trim().min(1).max(60),
  tone_of_voice: z.array(z.string().trim().min(1)).max(6).optional(),
  website: z.string().trim().max(120).optional(),
  instagram: z.string().trim().max(80).optional(),
  whatsapp: z.string().trim().max(40).optional(),
  default_background_id: z.string().trim().nullable().optional(),
});

export type BrandKit = z.infer<typeof brandKitSchema>;
export type BrandColor = z.infer<typeof brandColorSchema>;
export type BrandFont = z.infer<typeof brandFontSchema>;
export type BrandCustomBackground = z.infer<typeof brandCustomBackgroundSchema>;
export type BrandRebrandOutput = z.infer<typeof brandRebrandOutputSchema>;
