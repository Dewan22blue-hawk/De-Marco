import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { getBrandKit, listBrandProfiles } from "./actions"
import { BrandKitForm } from "./brand-kit-form"

export default async function BrandSettingsPage() {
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
  const [brand, profiles, orgRes] = await Promise.all([
    getBrandKit(orgId),
    listBrandProfiles(orgId),
    supabase
      .from("organizations")
      .select("name, website, email, phone")
      .eq("id", orgId)
      .maybeSingle(),
  ])

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <div className="clay-surface rounded-3xl border border-outline-variant/20 p-6 sm:p-8">
        <h1 className="text-headline-md font-bold text-on-surface">Brand Settings</h1>
        <p className="mt-1 max-w-2xl text-body-sm text-on-surface-variant">
          Kelola identitas merek, logo header, strategi background, kanal resmi footer, dan aturan AI yang tersinkronisasi otomatis ke Template Gallery, My Designs, dan Motion Studio.
        </p>
      </div>

      <BrandKitForm
        key={brand?.id || "new-brand"}
        initialData={brand}
        brandProfiles={profiles}
        organization={orgRes.data}
        organizationId={orgId}
      />
    </div>
  )
}
