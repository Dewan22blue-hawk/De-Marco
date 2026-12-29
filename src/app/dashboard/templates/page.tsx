import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { getBrandKit } from "@/app/dashboard/brand/actions"
import type { BrandPreviewIdentity } from "@/components/features/brand/BrandSlidePreview"
import { listTemplates, listTemplateCategories } from "./actions"
import { TemplateLibraryClient } from "./template-library-client"

export default async function TemplateLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string
    category?: string
    type?: string
    tab?: string
  }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("default_organization_id")
    .eq("id", user.id)
    .single()

  if (!profile?.default_organization_id) {
    return <div>No organization assigned.</div>
  }

  const orgId = profile.default_organization_id
  const params = await searchParams
  const search = params.q || ""
  const category = params.category || ""
  const type = params.type || ""
  const initialTab = params.tab === "library" ? "library" : "gallery"

  const [templatesResult, categories, brand, orgRes] = await Promise.all([
    listTemplates({
      search,
      category_id: category || undefined,
      template_type: type || undefined,
      limit: 50,
    }),
    listTemplateCategories(),
    getBrandKit(orgId),
    supabase
      .from("organizations")
      .select("name, website, phone")
      .eq("id", orgId)
      .maybeSingle(),
  ])

  const org = orgRes.data
  const colors = Array.isArray(brand?.brand_colors) ? brand.brand_colors : []
  const fonts = Array.isArray(brand?.brand_fonts) ? brand.brand_fonts : []

  const getPublicUrl = (asset: { storage_bucket?: string; storage_path?: string } | null | undefined) => {
    if (!asset?.storage_bucket || !asset?.storage_path) return null
    return supabase.storage.from(asset.storage_bucket).getPublicUrl(asset.storage_path).data.publicUrl
  }

  const brandIdentity: BrandPreviewIdentity = {
    name: brand?.name || org?.name || "Deraly",
    shortName: brand?.short_name || null,
    tagline: brand?.tagline || null,
    preferredCta: brand?.preferred_cta || null,
    logoUrl: getPublicUrl(brand?.logo) || "/logo-deraly.png",
    secondaryLogoUrl: getPublicUrl(brand?.secondary_logo),
    taglineLogoUrl: getPublicUrl(brand?.tagline_logo),
    hideRightHeaderLogo: Boolean(brand?.hide_right_header_logo),
    primaryColor:
      colors.find((c: { role?: string }) => c.role?.toLowerCase() === "primary")?.hex_code ||
      "#4F46E5",
    secondaryColor:
      colors.find((c: { role?: string }) => c.role?.toLowerCase() === "secondary")?.hex_code ||
      "#7C3AED",
    accentColor:
      colors.find((c: { role?: string }) => c.role?.toLowerCase() === "accent")?.hex_code ||
      "#06B6D4",
    headingFont:
      fonts.find((f: { role?: string }) => f.role?.toLowerCase() === "heading")?.font_family ||
      "Plus Jakarta Sans",
    bodyFont:
      fonts.find((f: { role?: string }) => f.role?.toLowerCase() === "body")?.font_family ||
      "Inter",
    website: brand?.website || org?.website || null,
    instagram: brand?.instagram || null,
    tiktok: brand?.tiktok || null,
    whatsapp: brand?.whatsapp || org?.phone || null,
    defaultBackgroundId: brand?.default_background_id || null,
    customBackgrounds: Array.isArray(brand?.custom_backgrounds)
      ? brand.custom_backgrounds
      : [],
  }

  return (
    <TemplateLibraryClient
      initialTemplates={templatesResult.data}
      totalCount={templatesResult.count}
      categories={categories}
      search={search}
      selectedCategory={category}
      selectedType={type}
      initialTab={initialTab}
      brandIdentity={brandIdentity}
    />
  )
}
