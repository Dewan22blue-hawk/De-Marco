import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getBrandKit } from '@/app/dashboard/brand/actions';
import { getVideoProject } from '../actions';
import { VideoStudioLoader } from './video-studio-loader';

export default async function VideoStudioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const project = await getVideoProject(id);
  if (!project) notFound();

  const orgId = project.organization_id as string;
  const [brandKit, orgRes, campRes] = await Promise.all([
    getBrandKit(orgId),
    supabase
      .from('organizations')
      .select('id, name, website, email, phone')
      .eq('id', orgId)
      .maybeSingle(),
    supabase
      .from('campaigns')
      .select('id, name')
      .eq('organization_id', orgId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return (
    <VideoStudioLoader
      projectId={project.id}
      initialTitle={project.title}
      initialDocument={project.document_json}
      initialSceneBriefs={project.scene_briefs_json ?? {}}
      initialCampaignId={project.campaign_id ?? ''}
      brandKit={brandKit}
      organization={orgRes.data}
      campaigns={campRes.data ?? []}
    />
  );
}
