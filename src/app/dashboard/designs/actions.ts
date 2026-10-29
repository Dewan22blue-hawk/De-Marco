"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { createAuditLog } from "@/lib/audit"
import { getTemplate } from "@/app/dashboard/templates/actions"
import { resolveTemplateVariablesWithAI } from "@/lib/ai/service"

export async function listDesigns(opts?: { 
  search?: string; 
  status?: string; 
  design_type?: string; 
  sort_by?: string; 
  sort_dir?: 'asc'|'desc'; 
  limit?: number; 
  offset?: number 
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  let query = supabase
    .from("designs")
    .select(`
      *,
      preview_asset:assets!preview_asset_id(*),
      source_template:templates!source_template_id(id, name)
    `, { count: "exact" })
    .eq("organization_id", profile.default_organization_id)
    .is("deleted_at", null)

  if (opts?.search) {
    query = query.ilike("name", `%${opts.search}%`)
  }

  if (opts?.status && opts.status !== "all") {
    query = query.eq("status", opts.status)
  } else {
    // If no status is specified, default to non-archived
    query = query.neq("status", "archived")
  }

  if (opts?.design_type && opts.design_type !== "all") {
    query = query.eq("design_type", opts.design_type)
  }

  const limit = opts?.limit || 24
  const offset = opts?.offset || 0

  if (opts?.sort_by) {
    query = query.order(opts.sort_by, { ascending: opts.sort_dir === 'asc' })
  } else {
    query = query.order("created_at", { ascending: false })
  }

  query = query.range(offset, offset + limit - 1)

  const { data, count, error } = await query

  if (error) {
    console.error("Error fetching designs:", error)
    return { data: [], count: 0 }
  }

  return { data, count: count || 0 }
}

export async function getDesign(designId: string) {
  const supabase = await createClient()
  
  const { data: design, error } = await supabase
    .from("designs")
    .select(`
      *,
      design_elements(*, asset:assets(*)),
      source_template:templates!source_template_id(id, name, width, height, unit),
      preview_asset:assets!preview_asset_id(*),
      background_asset:assets!background_asset_id(*)
    `)
    .eq("id", designId)
    .maybeSingle()

  if (error) {
    console.error("Error fetching design:", error)
    return null
  }

  return design
}

export async function createDesignFromTemplate(payload: { 
  templateId: string; 
  name: string; 
  variableValues?: Record<string, unknown>;
  background?: {
    assetId?: string | null;
    color?: string;
    fit?: string;
  }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  // Fetch source template
  const template = await getTemplate(payload.templateId)
  if (!template) throw new Error("Template not found")

  // Insert Design
  const { data: design, error: designError } = await supabase
    .from("designs")
    .insert({
      organization_id: profile.default_organization_id,
      source_template_id: template.id,
      source_template_version: template.current_version,
      brand_id: template.brand_id,
      name: payload.name,
      design_type: template.template_type,
      format_code: template.format_code,
      width: template.width,
      height: template.height,
      unit: template.unit,
      status: "draft",
      preview_asset_id: template.thumbnail_asset_id || null,
      background_asset_id: payload.background?.assetId !== undefined ? payload.background.assetId : (template.background_asset_id || null),
      background_color: payload.background?.color || "#ffffff",
      background_fit: payload.background?.fit || "cover",
      created_by: user.id
    })
    .select()
    .single()

  if (designError) throw designError

  // Map elements and override content based on variables
  const elementsToInsert = template.template_elements.map((el: any) => {
    const newEl = {
      design_id: design.id,
      source_template_element_id: el.id,
      element_type: el.element_type,
      asset_id: el.asset_id,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      rotation: el.rotation,
      opacity: el.opacity,
      z_index: el.z_index,
      visible: el.visible,
      locked: el.locked,
      content: el.content || {},
      style: el.style || {},
      metadata: el.metadata || {}
    }

    // Replace variable values if there's a match
    if (el.variable_id && payload.variableValues && payload.variableValues[el.variable_id] !== undefined) {
      const variableValue = payload.variableValues[el.variable_id];
      const variableDef = template.template_variables.find((v: any) => v.id === el.variable_id);
      
      if (variableDef?.variable_type === 'image') {
        newEl.asset_id = variableValue as string;
      } else {
        newEl.content = { ...newEl.content, text: variableValue };
      }
    }

    return newEl;
  });

  if (elementsToInsert.length > 0) {
    const { error: elementsError } = await supabase.from("design_elements").insert(elementsToInsert)
    if (elementsError) console.error("Error inserting design elements:", elementsError)
  }

  // Insert Design Version
  const { error: versionError } = await supabase
    .from("design_versions")
    .insert({
      design_id: design.id,
      version: 1,
      snapshot: { template_snapshot: template, variableValues: payload.variableValues },
      created_by: user.id
    })

  if (versionError) console.error("Error inserting design version:", versionError)

  // Increment template usage count (Service Role required if RLS blocks, but normally we can just call RPC or direct update if allowed)
  await supabase.from("templates").update({ usage_count: (template.usage_count || 0) + 1 }).eq("id", template.id)

  await createAuditLog({
    organization_id: profile.default_organization_id,
    table_name: "designs",
    record_id: design.id,
    action: "create",
    new_data: design
  })

  revalidatePath("/dashboard/designs")
  return { success: true, design }
}

export async function archiveDesign(designId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: design, error } = await supabase
    .from("designs")
    .update({ status: "archived", updated_at: new Date().toISOString(), updated_by: user.id })
    .eq("id", designId)
    .select("organization_id")
    .single()

  if (error || !design) {
    throw new Error(error?.message || "Design not found or archive blocked")
  }

  await createAuditLog({
    organization_id: design.organization_id,
    table_name: "designs",
    record_id: designId,
    action: "update",
    new_data: { status: "archived" }
  })

  revalidatePath("/dashboard/designs")
  return { success: true }
}

export async function deleteDesign(designId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: design, error } = await supabase
    .from("designs")
    .update({ deleted_at: new Date().toISOString(), updated_by: user.id })
    .eq("id", designId)
    .select("organization_id")
    .single()

  if (error || !design) {
    throw new Error(error?.message || "Design not found or delete blocked")
  }

  await createAuditLog({
    organization_id: design.organization_id,
    table_name: "designs",
    record_id: designId,
    action: "delete",
    old_data: { id: designId }
  })

  revalidatePath("/dashboard/designs")
  return { success: true }
}

export async function duplicateDesign(designId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const sourceDesign = await getDesign(designId)
  if (!sourceDesign) throw new Error("Design not found")

  const { data: design, error: designError } = await supabase
    .from("designs")
    .insert({
      organization_id: sourceDesign.organization_id,
      source_template_id: sourceDesign.source_template_id,
      source_template_version: sourceDesign.source_template_version,
      brand_id: sourceDesign.brand_id,
      name: `${sourceDesign.name} (Copy)`,
      design_type: sourceDesign.design_type,
      format_code: sourceDesign.format_code,
      width: sourceDesign.width,
      height: sourceDesign.height,
      unit: sourceDesign.unit,
      status: "draft",
      preview_asset_id: sourceDesign.preview_asset_id,
      background_asset_id: sourceDesign.background_asset_id,
      background_color: sourceDesign.background_color,
      background_fit: sourceDesign.background_fit,
      created_by: user.id
    })
    .select()
    .single()

  if (designError) throw designError

  const elementsToInsert = sourceDesign.design_elements.map((el: any) => ({
    design_id: design.id,
    source_template_element_id: el.source_template_element_id,
    element_type: el.element_type,
    asset_id: el.asset_id,
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
    rotation: el.rotation,
    opacity: el.opacity,
    z_index: el.z_index,
    visible: el.visible,
    locked: el.locked,
    content: el.content,
    style: el.style,
    metadata: el.metadata
  }))

  if (elementsToInsert.length > 0) {
    await supabase.from("design_elements").insert(elementsToInsert)
  }

  await createAuditLog({
    organization_id: design.organization_id,
    table_name: "designs",
    record_id: design.id,
    action: "create",
    new_data: design
  })

  revalidatePath("/dashboard/designs")
  return { success: true, design }
}

export async function updateDesignElements(designId: string, elements: any[]) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const sourceDesign = await getDesign(designId)
  if (!sourceDesign) throw new Error("Design not found")

  // Delete all existing elements for this design and insert the new state
  const { error: deleteError } = await supabase
    .from("design_elements")
    .delete()
    .eq("design_id", designId)

  if (deleteError) throw deleteError

  const elementsToInsert = elements.map(el => ({
    design_id: designId,
    parent_id: el.parent_id || null,
    source_template_element_id: el.source_template_element_id || null,
    element_type: el.element_type,
    asset_id: el.asset_id,
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
    rotation: el.rotation,
    opacity: el.opacity,
    z_index: el.z_index,
    visible: el.visible,
    locked: el.locked,
    content: el.content || {},
    style: el.style || {},
    metadata: el.metadata || {}
  }))

  if (elementsToInsert.length > 0) {
    const { error: insertError } = await supabase
      .from("design_elements")
      .insert(elementsToInsert)
      
    if (insertError) throw insertError
  }

  // Get current max version
  const { data: versionData } = await supabase
    .from("design_versions")
    .select("version")
    .eq("design_id", designId)
    .order("version", { ascending: false })
    .limit(1)

  const nextVersion = versionData && versionData.length > 0 ? (versionData[0].version || 0) + 1 : 1

  // Insert Design Version
  const { error: versionError } = await supabase
    .from("design_versions")
    .insert({
      design_id: designId,
      version: nextVersion,
      snapshot: { elements: elementsToInsert },
      created_by: user.id
    })

  if (versionError) {
    console.error("Error inserting design version:", versionError)
    throw versionError
  }

  // Update design current_version
  await supabase
    .from("designs")
    .update({ 
      current_version: nextVersion,
      updated_at: new Date().toISOString(),
      updated_by: user.id
    })
    .eq("id", designId)

  await createAuditLog({
    organization_id: sourceDesign.organization_id,
    table_name: "designs",
    record_id: designId,
    action: "update",
    new_data: { elements_count: elementsToInsert.length }
  })

  revalidatePath(`/dashboard/designs/${designId}`)
  return { success: true }
}

export async function magicFillDesignVariables(templateId: string, context: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  const template = await getTemplate(templateId)
  if (!template) throw new Error("Template not found")

  // Get active brand kit
  const { data: brandKit } = await supabase
    .from("brands")
    .select("*")
    .eq("organization_id", profile.default_organization_id)
    .eq("is_active", true)
    .limit(1)
    .single()

  // Get assets for images
  const { data: assets } = await supabase
    .from("assets")
    .select("id, name, description, tags, asset_type")
    .eq("organization_id", profile.default_organization_id)
    .eq("asset_type", "image")
    .limit(50)

  const variableValues = await resolveTemplateVariablesWithAI({
    organization_id: profile.default_organization_id,
    template,
    brandKit,
    assets: assets || [],
    context
  })

  return variableValues
}

export async function generateAIDesignDraft(input: {
  prompt: string
  dimension?: { width: number; height: number }
  templateId?: string
  campaignId?: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  const { generateHybridDesign } = await import("@/lib/ai/service")
  
  // Guard
  const { hasPermission } = await import("@/lib/auth/authorization")
  const isAllowed = await hasPermission("designs.create")
  if (!isAllowed) throw new Error("Forbidden")

  // Verify campaignId org-scoped if provided (anti-IDOR)
  let verifiedCampaignId: string | undefined = undefined
  if (input.campaignId) {
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", input.campaignId)
      .eq("organization_id", profile.default_organization_id)
      .is("deleted_at", null)
      .maybeSingle()
    if (campaign) {
      verifiedCampaignId = campaign.id
    } else {
      console.warn("Campaign not found or not in organization for AI draft:", input.campaignId)
    }
  }

  // Get active brand kit
  const { data: brandKit } = await supabase
    .from("brands")
    .select("*")
    .eq("organization_id", profile.default_organization_id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle()

  // Get active assets
  const { data: assets } = await supabase
    .from("assets")
    .select("id, name, asset_type, tags, description, storage_bucket, storage_path")
    .eq("organization_id", profile.default_organization_id)
    .is("deleted_at", null)
    .limit(50)

  return await generateHybridDesign({
    organization_id: profile.default_organization_id,
    request: {
      prompt: input.prompt,
      dimension: input.dimension,
      templateId: input.templateId,
      campaignId: verifiedCampaignId,
      assets: assets || [],
      brandContext: brandKit
    }
  })
}

export async function createDesignFromAIDraft(input: {
  name: string
  output: any
  previewAssetId: string
  campaignId?: string
  background?: {
    assetId?: string | null;
    color?: string;
    fit?: string;
  }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: profile } = await supabase.from("profiles").select("default_organization_id").eq("id", user.id).single()
  if (!profile?.default_organization_id) throw new Error("No organization assigned")

  const orgId = profile.default_organization_id

  const { hasPermission } = await import("@/lib/auth/authorization")
  const isAllowed = await hasPermission("designs.create")
  if (!isAllowed) throw new Error("Forbidden")

  const { DesignOutputSchema } = await import("@/schemas/ai-content")
  const validated = DesignOutputSchema.safeParse(input.output)
  if (!validated.success) throw new Error("Invalid design output format")

  const output = validated.data

  // Verify previewAssetId
  const { data: previewAsset } = await supabase
    .from("assets")
    .select("id")
    .eq("id", input.previewAssetId)
    .eq("organization_id", orgId)
    .maybeSingle()

  if (!previewAsset) throw new Error("Invalid preview asset")

  // P0 anti-IDOR for element assets
  const assetIds = output.elements.map(el => el.asset_id).filter(Boolean) as string[]
  const validAssetIds = new Set<string>()
  if (assetIds.length > 0) {
    const { data: validAssets } = await supabase
      .from("assets")
      .select("id")
      .eq("organization_id", orgId)
      .in("id", assetIds)
    
    if (validAssets) {
      validAssets.forEach(a => validAssetIds.add(a.id))
    }
  }

  // Get brand kit to associate if any
  const { data: brandKit } = await supabase
    .from("brands")
    .select("id")
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .maybeSingle()

  const formatCode = `AI-${Date.now()}`

  // Insert Design
  const { data: design, error: designError } = await supabase
    .from("designs")
    .insert({
      organization_id: orgId,
      name: input.name,
      design_type: output.design_type || 'social_post',
      format_code: formatCode,
      width: output.width || 1080,
      height: output.height || 1080,
      unit: 'px',
      brand_id: brandKit?.id || null,
      status: "draft",
      preview_asset_id: input.previewAssetId,
      background_asset_id: input.background?.assetId || null,
      background_color: input.background?.color || "#ffffff",
      background_fit: input.background?.fit || "cover",
      current_version: 1,
      created_by: user.id
    })
    .select()
    .single()

  if (designError) throw designError

  // Insert elements
  const elementsToInsert = output.elements.map((el, index) => {
    let finalAssetId = el.asset_id || null
    if (finalAssetId && !validAssetIds.has(finalAssetId)) {
      console.warn(`Asset ID ${finalAssetId} is invalid or not owned by org. Dropping from element.`)
      finalAssetId = null
    }

    return {
      design_id: design.id,
      element_type: el.type,
      asset_id: finalAssetId,
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
      rotation: el.rotation ?? 0,
      opacity: el.opacity ?? 1,
      z_index: el.z_index ?? index,
      visible: true,
      locked: false,
      content: el.content ? JSON.stringify({ text: el.content }) : null,
      style: el.style || {},
      metadata: {},
      created_by: user.id
    }
  })

  if (elementsToInsert.length > 0) {
    const { error: elementsError } = await supabase.from("design_elements").insert(elementsToInsert)
    if (elementsError) console.error("Error inserting design elements:", elementsError)
  }

  // Insert Version
  await supabase
    .from("design_versions")
    .insert({
      design_id: design.id,
      version: 1,
      snapshot: output,
      created_by: user.id
    })

  // Link to campaign if provided
  if (input.campaignId) {
    const { data: campaign } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", input.campaignId)
      .eq("organization_id", orgId)
      .is("deleted_at", null)
      .maybeSingle()

    if (campaign) {
      const canUpdateCampaign = await hasPermission("campaigns.update")
      if (canUpdateCampaign) {
        const { error: linkError } = await supabase
          .from("campaign_designs")
          .insert({
            campaign_id: campaign.id,
            design_id: design.id,
            role: "primary",
            added_by: user.id,
          })
        if (linkError && linkError.code !== "23505") {
          console.error("Failed to link design to campaign:", linkError)
        }
      } else {
        console.warn("User lacks campaigns.update permission; skipping campaign link for design:", design.id)
      }
    } else {
      console.warn("Campaign not found or not in organization; skipping campaign link for design:", input.campaignId)
    }
  }

  await createAuditLog({
    organization_id: orgId,
    table_name: "designs",
    record_id: design.id,
    action: "create",
    new_data: { type: 'ai_generated', id: design.id }
  })

  revalidatePath("/dashboard/designs")
  return { success: true, design: { id: design.id } }
}

export async function updateDesignBackground(
  designId: string, 
  input: { 
    background_asset_id?: string | null; 
    background_color?: string; 
    background_fit?: string;
  }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const { data: design } = await supabase
    .from("designs")
    .select("organization_id, background_asset_id, background_color, background_fit")
    .eq("id", designId)
    .single()

  if (!design) throw new Error("Design not found")

  // Permission check
  const { hasPermission } = await import("@/lib/auth/authorization")
  const isAllowed = await hasPermission("designs.update")
  if (!isAllowed) throw new Error("Forbidden")

  // Anti-IDOR for asset
  if (input.background_asset_id) {
    const { data: asset } = await supabase
      .from("assets")
      .select("id")
      .eq("id", input.background_asset_id)
      .eq("organization_id", design.organization_id)
      .maybeSingle()
    
    if (!asset) throw new Error("Invalid background asset")
  }

  const { error } = await supabase
    .from("designs")
    .update({
      background_asset_id: input.background_asset_id !== undefined ? input.background_asset_id : design.background_asset_id,
      background_color: input.background_color !== undefined ? input.background_color : design.background_color,
      background_fit: input.background_fit !== undefined ? input.background_fit : design.background_fit,
      updated_at: new Date().toISOString(),
      updated_by: user.id
    })
    .eq("id", designId)

  if (error) throw error

  await createAuditLog({
    organization_id: design.organization_id,
    table_name: "designs",
    record_id: designId,
    action: "update",
    new_data: { 
      background_asset_id: input.background_asset_id,
      background_color: input.background_color,
      background_fit: input.background_fit
    }
  })

  revalidatePath(`/dashboard/designs/${designId}`)
  return { success: true }
}


