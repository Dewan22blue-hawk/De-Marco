'use client';

import dynamic from 'next/dynamic';
import { Loading } from '@/components/ui/loading';

export const VideoStudioLoader = dynamic(
  () =>
    import('@/components/features/video/studio/VideoStudioClient').then(
      (mod) => mod.VideoStudioClient
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[60vh] items-center justify-center">
        <Loading />
      </div>
    ),
  }
);
