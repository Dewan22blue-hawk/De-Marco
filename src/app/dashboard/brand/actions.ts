"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import {
  brandKitSchema,
  type BrandCustomBackground,
  type BrandRebrandOutput,
} from "@/schemas/brand"
import { createAuditLog } from "@/lib/audit"
import { saveAssetMetadata } from "@/app/dashboard/assets/actions"
import { generateBrandRebrandWithAI } from "@/lib/ai/service"

const BRAND_SELECT_WITH_RELATIONS = `
  *,
  brand_colors (*),
  brand_fonts (*),
  logo:assets!logo_asset_id (id, name, storage_path, storage_bucket),
  secondary_logo:assets!secondary_logo_asset_id (id, name, storage_path, storage_bucket),
  tagline_logo:assets!tagline_logo_asset_id (id, name, storage_path, storage_bucket)
`

async function requireOrgMember(organizationId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: member } = await supabase
    .from("organization_members")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle()

  if (!member) throw new Error("Forbidden: Not a member of this organization")

  return { supabase, user }
}

async function verifyOrgAssets(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  assetIds: Array<string | null | undefined>
) {
  const cleanIds = Array.from(
    new Set(assetIds.filter((id): id is string => Boolean(id && id.trim())))
  )
  if (cleanIds.length === 0) return

  const { data: validAssets, error } = await supabase
    .from("assets")
    .select("id")
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .in("id", cleanIds)

  if (error) throw new Error(error.message)

  const foundSet = new Set((validAssets ?? []).map((a) => a.id))
  const invalid = cleanIds.filter((id) => !foundSet.has(id))
  if (invalid.length > 0) {
    throw new Error("Satu atau lebih aset logo/background bukan milik organisasi aktif.")
  }
}

export async function getBrandKit(organizationId: string) {
  const supabase = await createClient()

  const { data: defaultBrand, error: brandError } = await supabase
    .from("brands")
    .select(BRAND_SELECT_WITH_RELATIONS)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (brandError) {
    console.error("Error fetching brand kit:", brandError)
    return null
  }

  return defaultBrand
}

export async function listBrandProfiles(organizationId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("brands")
    .select(BRAND_SELECT_WITH_RELATIONS)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true })

  if (error) {
    console.error("Error listing brand profiles:", error)
    return []
  }

  return data ?? []
}

export async function switchActiveBrand(organizationId: string, brandId: string) {
  const { supabase, user } = await requireOrgMember(organizationId)

  const { data: target } = await supabase
    .from("brands")
    .select("*")
    .eq("id", brandId)
    .eq("organization_id", organizationId)
    .is("deleted_at", null)
    .maybeSingle()

  if (!target) throw new Error("Profil brand tidak ditemukan.")

  await supabase
    .from("brands")
    .update({ is_default: false })
    .eq("organization_id", organizationId)
    .neq("id", brandId)

  const { error } = await supabase
    .from("brands")
    .update({
      is_default: true,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq("id", brandId)
    .eq("organization_id", organizationId)

  if (error) throw new Error(error.message)

  await createAuditLog({
    organization_id: organizationId,
    table_name: "brands",
    record_id: brandId,
    action: "update",
    new_data: { is_default: true, name: target.name },
  })

  revalidatePath("/dashboard/brand")
  revalidatePath("/dashboard/templates")
  revalidatePath("/dashboard/videos")
  return { success: true }
}

export async function createBrandProfile(
  organizationId: string,
  payload: { name: string; tagline?: string }
) {
  const { supabase, user } = await requireOrgMember(organizationId)
  const cleanName = payload.name.trim()
  if (!cleanName) throw new Error("Nama profil brand wajib diisi.")

  const baseSlug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const slug = `${baseSlug || "brand"}-${Date.now().toString(36).slice(-4)}`
  const shortName = cleanName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 6)

  await supabase
    .from("brands")
    .update({ is_default: false })
    .eq("organization_id", organizationId)

  const { data: created, error } = await supabase
    .from("brands")
    .insert({
      organization_id: organizationId,
      name: cleanName,
      short_name: shortName || cleanName.slice(0, 6).toUpperCase(),
      slug,
      tagline: payload.tagline?.trim() || null,
      is_default: true,
      is_active: true,
      created_by: user.id,
      updated_by: user.id,
    })
    .select()
    .single()

  if (error || !created) throw new Error(error?.message || "Gagal membuat profil brand baru.")

  await supabase.from("brand_colors").insert([
    { brand_id: created.id, name: "Primary", hex_code: "#4F46E5", role: "primary", sort_order: 0 },
    { brand_id: created.id, name: "Secondary", hex_code: "#7C3AED", role: "secondary", sort_order: 1 },
    { brand_id: created.id, name: "Accent", hex_code: "#06B6D4", role: "accent", sort_order: 2 },
  ])

  await supabase.from("brand_fonts").insert([
    { brand_id: created.id, name: "Heading", role: "heading", font_family: "Plus Jakarta Sans", is_active: true },
    { brand_id: created.id, name: "Body", role: "body", font_family: "Inter", is_active: true },
  ])

  await createAuditLog({
    organization_id: organizationId,
    table_name: "brands",
    record_id: created.id,
    action: "create",
    new_data: created,
  })

  revalidatePath("/dashboard/brand")
  revalidatePath("/dashboard/templates")
  revalidatePath("/dashboard/videos")
  return { success: true, brandId: created.id as string }
}

export async function deleteBrandProfile(organizationId: string, brandId: string) {
  const { supabase, user } = await requireOrgMember(organizationId)

  const { data: allBrands } = await supabase
    .from("brands")
    .select("id, is_default")
    .eq("organization_id", organizationId)
    .is("deleted_at", null)

  if (!allBrands || allBrands.length <= 1) {
    throw new Error("Organisasi harus memiliki minimal satu profil brand aktif.")
  }

  const target = allBrands.find((b) => b.id === brandId)
  if (!target) throw new Error("Profil brand tidak ditemukan.")

  const { error } = await supabase
    .from("brands")
    .update({
      deleted_at: new Date().toISOString(),
      is_default: false,
      is_active: false,
      updated_by: user.id,
    })
    .eq("id", brandId)
    .eq("organization_id", organizationId)

  if (error) throw new Error(error.message)

  if (target.is_default) {
    const fallback = allBrands.find((b) => b.id !== brandId)
    if (fallback) {
      await supabase
        .from("brands")
        .update({ is_default: true, updated_by: user.id })
        .eq("id", fallback.id)
        .eq("organization_id", organizationId)
    }
  }

  await createAuditLog({
    organization_id: organizationId,
    table_name: "brands",
    record_id: brandId,
    action: "delete",
    old_data: { id: brandId },
  })

  revalidatePath("/dashboard/brand")
  revalidatePath("/dashboard/templates")
  revalidatePath("/dashboard/videos")
  return { success: true }
}

export async function upsertBrandKit(organizationId: string, data: Record<string, unknown>) {
  const { supabase, user } = await requireOrgMember(organizationId)

  const targetBrandId = typeof data.id === "string" && data.id.trim() ? data.id.trim() : null

  const baseSlug = String(data.slug || data.name || "brand")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")

  const validatedBrand = brandKitSchema.parse({
    ...data,
    organization_id: organizationId,
    slug: baseSlug || "brand",
  })

  const customBgs: BrandCustomBackground[] = validatedBrand.custom_backgrounds ?? []
  await verifyOrgAssets(supabase, organizationId, [
    validatedBrand.logo_asset_id,
    validatedBrand.secondary_logo_asset_id,
    validatedBrand.tagline_logo_asset_id,
    ...customBgs.map((bg) => bg.assetId),
  ])

  let oldBrand: Record<string, any> | null = null
  if (targetBrandId) {
    const { data: found } = await supabase
      .from("brands")
      .select("*")
      .eq("id", targetBrandId)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .maybeSingle()
    oldBrand = found
  } else {
    const { data: found } = await supabase
      .from("brands")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("is_default", true)
      .is("deleted_at", null)
      .maybeSingle()
    oldBrand = found
  }

  const finalSlug = oldBrand?.slug || validatedBrand.slug

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .upsert({
      id: oldBrand?.id,
      organization_id: organizationId,
      name: validatedBrand.name,
      short_name: validatedBrand.short_name || null,
      slug: finalSlug,
      tagline: validatedBrand.tagline || null,
      description: validatedBrand.description || null,
      preferred_cta: validatedBrand.preferred_cta || null,
      tone_of_voice: validatedBrand.tone_of_voice || [],
      forbidden_words: validatedBrand.forbidden_words || [],
      logo_asset_id: validatedBrand.logo_asset_id || null,
      secondary_logo_asset_id: validatedBrand.secondary_logo_asset_id || null,
      tagline_logo_asset_id: validatedBrand.tagline_logo_asset_id || null,
      hide_right_header_logo: validatedBrand.hide_right_header_logo ?? false,
      website: validatedBrand.website || null,
      instagram: validatedBrand.instagram || null,
      tiktok: validatedBrand.tiktok || null,
      facebook: validatedBrand.facebook || null,
      whatsapp: validatedBrand.whatsapp || null,
      default_background_id: validatedBrand.default_background_id || null,
      custom_backgrounds: customBgs,
      is_default: oldBrand ? Boolean(oldBrand.is_default) : true,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
      created_by: oldBrand ? oldBrand.created_by : user.id,
    })
    .select()
    .single()

  if (brandError) throw brandError

  if (data.colors && Array.isArray(data.colors)) {
    const newColorIds = data.colors
      .map((c: Record<string, unknown>) => c.id)
      .filter((id: unknown) => id && typeof id === "string" && !id.startsWith("new_"))

    if (oldBrand) {
      if (newColorIds.length > 0) {
        await supabase
          .from("brand_colors")
          .delete()
          .eq("brand_id", brand.id)
          .not("id", "in", `(${newColorIds.join(",")})`)
      } else {
        await supabase.from("brand_colors").delete().eq("brand_id", brand.id)
      }
    }

    const colorsToUpsert = data.colors.map((c: Record<string, unknown>) => {
      const colorObj: Record<string, unknown> = {
        brand_id: brand.id,
        name: c.name,
        hex_code: c.hex_code,
        role: c.role,
        sort_order: c.sort_order || 0,
      }
      if (typeof c.id === "string" && !c.id.startsWith("new_")) {
        colorObj.id = c.id
      }
      return colorObj
    })

    const { error: colorError } = await supabase.from("brand_colors").upsert(colorsToUpsert)
    if (colorError) console.error("Color sync error:", colorError)
  }

  if (data.fonts && Array.isArray(data.fonts)) {
    const fontsToUpsert = data.fonts.map((f: Record<string, unknown>) => {
      const fontObj: Record<string, unknown> = {
        brand_id: brand.id,
        name: f.name,
        role: f.role,
        font_family: f.font_family,
        weights: f.weights || [],
        is_active: true,
      }
      if (typeof f.id === "string" && !f.id.startsWith("new_")) {
        fontObj.id = f.id
      }
      return fontObj
    })

    const { error: fontError } = await supabase
      .from("brand_fonts")
      .upsert(fontsToUpsert, { onConflict: "brand_id, role" })
    if (fontError) console.error("Font sync error:", fontError)
  }

  await createAuditLog({
    organization_id: organizationId,
    table_name: "brands",
    record_id: brand.id,
    action: oldBrand ? "update" : "create",
    old_data: oldBrand,
    new_data: brand,
  })

  revalidatePath("/dashboard/brand")
  revalidatePath("/dashboard/templates")
  revalidatePath("/dashboard/videos")
  return { success: true, data: brand }
}

export async function generateBrandRebrandAction(
  organizationId: string,
  brief: string
): Promise<BrandRebrandOutput> {
  await requireOrgMember(organizationId)
  if (!brief.trim()) throw new Error("Tuliskan brief singkat brand terlebih dahulu.")
  return generateBrandRebrandWithAI({
    organization_id: organizationId,
    brief: brief.trim(),
  })
}

export async function uploadBrandLogo(
  organizationId: string,
  brandId: string,
  assetData: Record<string, unknown>
) {
  const { supabase, user } = await requireOrgMember(organizationId)

  const asset = await saveAssetMetadata({
    ...assetData,
    asset_type: "image",
  } as Parameters<typeof saveAssetMetadata>[0])

  const { error: updateError } = await supabase
    .from("brands")
    .update({
      logo_asset_id: asset.id,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq("id", brandId)
    .eq("organization_id", organizationId)

  if (updateError) throw updateError

  await createAuditLog({
    organization_id: organizationId,
    table_name: "brands",
    record_id: brandId,
    action: "update",
    new_data: { logo_asset_id: asset.id },
  })

  revalidatePath("/dashboard/brand")
  return { success: true, asset }
}
