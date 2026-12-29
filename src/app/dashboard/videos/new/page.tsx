import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getBrandKit } from '@/app/dashboard/brand/actions';
import { VideoSetupClient } from './video-setup-client';

export default async function NewVideoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('default_organization_id')
    .eq('id', user.id)
    .single();

  if (!profile?.default_organization_id) {
    redirect('/dashboard');
  }

  const orgId = profile.default_organization_id;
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
    <VideoSetupClient
      brandKit={brandKit}
      organization={orgRes.data}
      campaigns={campRes.data ?? []}
    />
  );
}
