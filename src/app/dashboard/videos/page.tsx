import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { listVideoProjects } from './actions';
import { VideoLibraryClient, type VideoProjectSummary } from './video-library-client';

export default async function VideoLibraryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data } = await listVideoProjects({ limit: 50 });

  return <VideoLibraryClient initialProjects={data as unknown as VideoProjectSummary[]} />;
}
