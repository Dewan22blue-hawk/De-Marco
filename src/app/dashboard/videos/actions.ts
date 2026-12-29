'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAuditLog } from '@/lib/audit';
import { hasPermission } from '@/lib/auth/authorization';
import {
  generateVideoOutlineWithAI,
  generateVideoSceneWithAI,
} from '@/lib/ai/service';
import {
  extractDeralyAssetIds,
  inferAspectRatio,
  motionVideoSchema,
  type AnimationStyleId,
  type MotionVideoDocument,
  type VideoOutlineOutput,
  type VideoScene,
} from '@/schemas/motion-video';
import type { SceneBriefState } from '@/lib/video/core/auto-scene-builder';

async function getAuthenticatedOrg() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data: profile } = await supabase
    .from('profiles')
    .select('default_organization_id')
    .eq('id', user.id)
    .single();

  if (!profile?.default_organization_id) {
    throw new Error('No organization assigned');
  }

  return { supabase, user, organizationId: profile.default_organization_id as string };
}

async function assertOrgAssetsValid(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  assetIds: string[]
) {
  if (assetIds.length === 0) return;
  const uniqueIds = Array.from(new Set(assetIds));
  const { data: rows, error } = await supabase
    .from('assets')
    .select('id')
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .in('id', uniqueIds);

  if (error) throw new Error(error.message);
  const found = new Set((rows ?? []).map((r) => r.id));
  const missing = uniqueIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new Error('Satu atau lebih aset tidak ditemukan atau bukan milik organisasi Anda.');
  }
}

export async function listVideoProjects(opts?: {
  search?: string;
  status?: string;
  aspectRatio?: string;
  limit?: number;
  offset?: number;
}) {
  const { supabase, organizationId } = await getAuthenticatedOrg();

  let query = supabase
    .from('video_projects')
    .select(
      `
      id, title, status, aspect_ratio, width, height, fps, duration_seconds,
      current_version, thumbnail_asset_id, rendered_asset_id, campaign_id,
      created_at, updated_at,
      thumbnail_asset:assets!thumbnail_asset_id(id, storage_bucket, storage_path, mime_type),
      rendered_asset:assets!rendered_asset_id(id, name, storage_bucket, storage_path, file_size, mime_type),
      campaign:campaigns!campaign_id(id, name)
    `,
      { count: 'exact' }
    )
    .eq('organization_id', organizationId)
    .is('deleted_at', null);

  if (opts?.search?.trim()) {
    const safe = opts.search.trim().replace(/[^\w\s-]/gi, '');
    if (safe) query = query.ilike('title', `%${safe}%`);
  }

  if (opts?.status && opts.status !== 'all') {
    query = query.eq('status', opts.status);
  } else {
    query = query.neq('status', 'archived');
  }

  if (opts?.aspectRatio && opts.aspectRatio !== 'all') {
    query = query.eq('aspect_ratio', opts.aspectRatio);
  }

  const limit = opts?.limit ?? 24;
  const offset = opts?.offset ?? 0;

  const { data, count, error } = await query
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    console.error('Error listing video projects:', error);
    return { data: [], count: 0 };
  }

  return { data: data ?? [], count: count ?? 0 };
}

export async function getVideoProject(projectId: string) {
  const { supabase, organizationId } = await getAuthenticatedOrg();

  const { data, error } = await supabase
    .from('video_projects')
    .select(
      `
      *,
      thumbnail_asset:assets!thumbnail_asset_id(id, name, storage_bucket, storage_path, mime_type),
      rendered_asset:assets!rendered_asset_id(id, name, storage_bucket, storage_path, file_size, mime_type),
      campaign:campaigns!campaign_id(id, name)
    `
    )
    .eq('id', projectId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    console.error('Error fetching video project:', error);
    return null;
  }

  return data;
}

export async function createVideoProject(payload: {
  title?: string;
  document: MotionVideoDocument;
  sceneBriefs?: Record<string, SceneBriefState>;
  campaignId?: string | null;
  contentId?: string | null;
  brandId?: string | null;
}) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.create');
  if (!allowed) throw new Error('Forbidden: Anda tidak memiliki izin membuat proyek video.');

  const validated = motionVideoSchema.safeParse(payload.document);
  if (!validated.success) {
    throw new Error(
      `Dokumen video tidak valid: ${validated.error.issues.map((i) => i.message).join(', ')}`
    );
  }
  const doc = validated.data;

  // Anti-IDOR check for every asset reference inside document_json
  await assertOrgAssetsValid(supabase, organizationId, extractDeralyAssetIds(doc));

  let verifiedCampaignId: string | null = null;
  if (payload.campaignId) {
    const { data: camp } = await supabase
      .from('campaigns')
      .select('id')
      .eq('id', payload.campaignId)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .maybeSingle();
    if (camp) verifiedCampaignId = camp.id;
  }

  let verifiedContentId: string | null = null;
  if (payload.contentId) {
    const { data: content } = await supabase
      .from('contents')
      .select('id')
      .eq('id', payload.contentId)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .maybeSingle();
    if (content) verifiedContentId = content.id;
  }

  const totalSec = Number(
    doc.scenes.reduce((sum, s) => sum + Math.max(0.5, s.duration), 0).toFixed(2)
  );
  const title = payload.title?.trim() || doc.meta.title;
  const aspectRatio = inferAspectRatio(doc.config.width, doc.config.height);

  const { data: project, error } = await supabase
    .from('video_projects')
    .insert({
      organization_id: organizationId,
      brand_id: payload.brandId || null,
      campaign_id: verifiedCampaignId,
      content_id: verifiedContentId,
      title,
      status: 'draft',
      aspect_ratio: aspectRatio,
      width: doc.config.width,
      height: doc.config.height,
      fps: doc.config.fps,
      duration_seconds: totalSec,
      document_json: doc,
      scene_briefs_json: payload.sceneBriefs ?? {},
      current_version: 1,
      created_by: user.id,
      updated_by: user.id,
    })
    .select()
    .single();

  if (error || !project) throw new Error(error?.message || 'Gagal menyimpan proyek video.');

  await supabase.from('video_project_versions').insert({
    video_project_id: project.id,
    version: 1,
    change_note: 'Initial version',
    document_snapshot: doc,
    created_by: user.id,
  });

  await createAuditLog({
    organization_id: organizationId,
    table_name: 'video_projects',
    record_id: project.id,
    action: 'create',
    new_data: { id: project.id, title, aspect_ratio: aspectRatio },
  });

  revalidatePath('/dashboard/videos');
  return { success: true, project };
}

export async function updateVideoProject(
  projectId: string,
  payload: {
    title?: string;
    document: MotionVideoDocument;
    sceneBriefs?: Record<string, SceneBriefState>;
    campaignId?: string | null;
    saveVersion?: boolean;
    changeNote?: string;
  }
) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.update');
  if (!allowed) throw new Error('Forbidden: Anda tidak memiliki izin mengubah proyek video.');

  const { data: existing } = await supabase
    .from('video_projects')
    .select('id, current_version, title')
    .eq('id', projectId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!existing) throw new Error('Proyek video tidak ditemukan.');

  const validated = motionVideoSchema.safeParse(payload.document);
  if (!validated.success) {
    throw new Error(
      `Dokumen video tidak valid: ${validated.error.issues.map((i) => i.message).join(', ')}`
    );
  }
  const doc = validated.data;

  await assertOrgAssetsValid(supabase, organizationId, extractDeralyAssetIds(doc));

  let verifiedCampaignId: string | null | undefined = undefined;
  if (payload.campaignId !== undefined) {
    if (!payload.campaignId) {
      verifiedCampaignId = null;
    } else {
      const { data: camp } = await supabase
        .from('campaigns')
        .select('id')
        .eq('id', payload.campaignId)
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .maybeSingle();
      verifiedCampaignId = camp?.id ?? null;
    }
  }

  const totalSec = Number(
    doc.scenes.reduce((sum, s) => sum + Math.max(0.5, s.duration), 0).toFixed(2)
  );
  const aspectRatio = inferAspectRatio(doc.config.width, doc.config.height);
  const nextVersion = payload.saveVersion
    ? (existing.current_version || 1) + 1
    : existing.current_version || 1;

  const updateFields: Record<string, unknown> = {
    title: payload.title?.trim() || doc.meta.title,
    aspect_ratio: aspectRatio,
    width: doc.config.width,
    height: doc.config.height,
    fps: doc.config.fps,
    duration_seconds: totalSec,
    document_json: doc,
    current_version: nextVersion,
    updated_at: new Date().toISOString(),
    updated_by: user.id,
  };
  if (payload.sceneBriefs !== undefined) {
    updateFields.scene_briefs_json = payload.sceneBriefs;
  }
  if (verifiedCampaignId !== undefined) {
    updateFields.campaign_id = verifiedCampaignId;
  }

  const { data: updated, error } = await supabase
    .from('video_projects')
    .update(updateFields)
    .eq('id', projectId)
    .eq('organization_id', organizationId)
    .select()
    .single();

  if (error || !updated) throw new Error(error?.message || 'Gagal memperbarui proyek video.');

  if (payload.saveVersion) {
    await supabase.from('video_project_versions').insert({
      video_project_id: projectId,
      version: nextVersion,
      change_note: payload.changeNote || 'Saved snapshot',
      document_snapshot: doc,
      created_by: user.id,
    });
  }

  await createAuditLog({
    organization_id: organizationId,
    table_name: 'video_projects',
    record_id: projectId,
    action: 'update',
    new_data: { version: nextVersion, title: updated.title },
  });

  revalidatePath('/dashboard/videos');
  revalidatePath(`/dashboard/videos/${projectId}`);
  return { success: true, project: updated };
}

export async function duplicateVideoProject(projectId: string) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.create');
  if (!allowed) throw new Error('Forbidden: Anda tidak memiliki izin menduplikasi proyek video.');

  const source = await getVideoProject(projectId);
  if (!source) throw new Error('Proyek video tidak ditemukan.');

  const { data: copy, error } = await supabase
    .from('video_projects')
    .insert({
      organization_id: organizationId,
      brand_id: source.brand_id,
      campaign_id: source.campaign_id,
      content_id: source.content_id,
      title: `${source.title} (Copy)`,
      status: 'draft',
      aspect_ratio: source.aspect_ratio,
      width: source.width,
      height: source.height,
      fps: source.fps,
      duration_seconds: source.duration_seconds,
      document_json: source.document_json,
      scene_briefs_json: source.scene_briefs_json,
      current_version: 1,
      created_by: user.id,
      updated_by: user.id,
    })
    .select()
    .single();

  if (error || !copy) throw new Error(error?.message || 'Gagal menduplikasi proyek video.');

  await createAuditLog({
    organization_id: organizationId,
    table_name: 'video_projects',
    record_id: copy.id,
    action: 'create',
    new_data: { duplicated_from: projectId, title: copy.title },
  });

  revalidatePath('/dashboard/videos');
  return { success: true, project: copy };
}

export async function archiveVideoProject(projectId: string) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.update');
  if (!allowed) throw new Error('Forbidden: Anda tidak memiliki izin mengarsipkan proyek video.');

  const { error } = await supabase
    .from('video_projects')
    .update({ status: 'archived', updated_at: new Date().toISOString(), updated_by: user.id })
    .eq('id', projectId)
    .eq('organization_id', organizationId);

  if (error) throw new Error(error.message);

  await createAuditLog({
    organization_id: organizationId,
    table_name: 'video_projects',
    record_id: projectId,
    action: 'update',
    new_data: { status: 'archived' },
  });

  revalidatePath('/dashboard/videos');
  return { success: true };
}

export async function deleteVideoProject(projectId: string) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.delete');
  if (!allowed) throw new Error('Forbidden: Anda tidak memiliki izin menghapus proyek video.');

  const { error } = await supabase
    .from('video_projects')
    .update({ deleted_at: new Date().toISOString(), updated_by: user.id })
    .eq('id', projectId)
    .eq('organization_id', organizationId);

  if (error) throw new Error(error.message);

  await createAuditLog({
    organization_id: organizationId,
    table_name: 'video_projects',
    record_id: projectId,
    action: 'delete',
    old_data: { id: projectId },
  });

  revalidatePath('/dashboard/videos');
  return { success: true };
}

export async function linkRenderedVideoAsset(
  projectId: string,
  payload: { renderedAssetId: string; thumbnailAssetId?: string | null }
) {
  const { supabase, user, organizationId } = await getAuthenticatedOrg();
  const allowed = await hasPermission('videos.update');
  if (!allowed) throw new Error('Forbidden');

  const idsToCheck = [payload.renderedAssetId];
  if (payload.thumbnailAssetId) idsToCheck.push(payload.thumbnailAssetId);
  await assertOrgAssetsValid(supabase, organizationId, idsToCheck);

  const { error } = await supabase
    .from('video_projects')
    .update({
      rendered_asset_id: payload.renderedAssetId,
      ...(payload.thumbnailAssetId ? { thumbnail_asset_id: payload.thumbnailAssetId } : {}),
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq('id', projectId)
    .eq('organization_id', organizationId);

  if (error) throw new Error(error.message);

  revalidatePath('/dashboard/videos');
  revalidatePath(`/dashboard/videos/${projectId}`);
  return { success: true };
}

export async function generateOutlineAction(input: {
  topic: string;
  sceneCount: number;
  animationStyle: AnimationStyleId;
  aspectRatio: string;
}): Promise<VideoOutlineOutput> {
  const { supabase, organizationId } = await getAuthenticatedOrg();
  const { data: brandKit } = await supabase
    .from('brands')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('is_default', true)
    .maybeSingle();

  return generateVideoOutlineWithAI({
    organization_id: organizationId,
    topic: input.topic,
    sceneCount: input.sceneCount,
    animationStyle: input.animationStyle,
    aspectRatio: input.aspectRatio,
    brandKit,
  });
}

export async function generateSceneAction(input: {
  videoTitle: string;
  sceneId: string;
  sceneIndex: number;
  totalScenes: number;
  sceneTitle: string;
  discussion: string;
  durationSec: number;
  width: number;
  height: number;
  background: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  animationStyle: AnimationStyleId;
}): Promise<VideoScene> {
  const { supabase, organizationId } = await getAuthenticatedOrg();
  const { data: brandKit } = await supabase
    .from('brands')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('is_default', true)
    .maybeSingle();

  return generateVideoSceneWithAI({
    organization_id: organizationId,
    ...input,
    brandKit,
  });
}
