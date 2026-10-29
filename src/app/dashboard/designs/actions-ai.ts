"use server"

import { createClient } from "@/lib/supabase/server"
import { saveAssetMetadata } from "@/app/dashboard/assets/actions"
import { createAuditLog } from "@/lib/audit"
import { revalidatePath } from "next/cache"
import { hasPermission } from "@/lib/auth/authorization"

export async function generateBackgroundImage(input: {
  prompt: string;
  width: number;
  height: number;
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  const isAllowed = await hasPermission("assets.create")
  if (!isAllowed) throw new Error("Forbidden")

  // Use Pollinations AI for free Flux generation
  const encodedPrompt = encodeURIComponent(input.prompt)
  const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${input.width}&height=${input.height}&model=flux&nologo=true&seed=${Math.floor(Math.random() * 100000)}`

  // Fetch the image
  const response = await fetch(imageUrl)
  if (!response.ok) throw new Error("Failed to generate background image")
  
  const blob = await response.blob()
  const arrayBuffer = await blob.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  // Upload to Supabase Storage
  const path = `designs/bg-ai-${Date.now()}-${Math.random().toString(36).substring(7)}.png`
  const { error: uploadError } = await supabase.storage
    .from('assets')
    .upload(path, buffer, { contentType: 'image/png' })

  if (uploadError) throw uploadError

  // Save metadata
  const asset = await saveAssetMetadata({
    name: `AI BG: ${input.prompt.slice(0, 20)}...`,
    mime_type: 'image/png',
    file_size: blob.size,
    storage_bucket: 'assets',
    storage_path: path,
    asset_type: 'image',
    tags: ['ai-generated', 'background']
  })

  await createAuditLog({
    organization_id: profile.default_organization_id,
    table_name: "assets",
    record_id: asset.id,
    action: "create",
    new_data: { type: 'ai_generated_background', prompt: input.prompt }
  })

  revalidatePath('/dashboard/assets')
  
  return {
    id: asset.id,
    url: imageUrl, // return the AI URL directly for preview
    storage_bucket: asset.storage_bucket,
    storage_path: asset.storage_path,
    name: asset.name
  }
}
