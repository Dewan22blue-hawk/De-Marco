'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { VideoBrandOverlay } from '@/lib/video/brand-adapter';
import type { CompiledTimeline } from '@/lib/video/core/compiler';
import { formatTimecode } from '@/lib/video/core/timeline';
import type { MotionVideoDocument } from '@/schemas/motion-video';
import { VideoRuntimeContext } from '../remotion/asset-context';
import { MotionVideoComposition } from '../remotion/MotionVideoComposition';

interface VideoPreviewProps {
  document: MotionVideoDocument;
  brandOverlay: VideoBrandOverlay;
  timeline: CompiledTimeline;
  activeSceneIndex: number;
  playerRef: React.RefObject<PlayerRef | null>;
  onSelectScene: (index: number, seekPlayer?: boolean) => void;
}

export function VideoPreview({
  document: doc,
  brandOverlay,
  timeline,
  activeSceneIndex,
  playerRef,
  onSelectScene,
}: VideoPreviewProps) {
  const [previewScope, setPreviewScope] = useState<'full' | 'scene'>('full');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [stageSize, setStageSize] = useState({ w: 540, h: 640 });
  const stageRef = useRef<HTMLDivElement>(null);

  const activeScene = timeline.scenes[activeSceneIndex] ?? timeline.scenes[0];

  const runtimeValue = useMemo(
    () => ({
      brand: brandOverlay,
    }),
    [brandOverlay]
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onFrameUpdate = (e: { detail: { frame: number } }) => {
      setCurrentFrame(e.detail.frame);
    };

    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPause);
    player.addEventListener('ended', onEnded);
    player.addEventListener('frameupdate', onFrameUpdate);

    return () => {
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPause);
      player.removeEventListener('ended', onEnded);
      player.removeEventListener('frameupdate', onFrameUpdate);
    };
  }, [playerRef, timeline.totalFrames, isFullscreen]);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (isPlaying) p.pause();
    else p.play();
  };

  const restartPreview = () => {
    const p = playerRef.current;
    if (!p) return;
    p.seekTo(previewScope === 'scene' && activeScene ? activeScene.startFrame : 0);
  };

  const aspect = timeline.width / Math.max(1, timeline.height);
  const availW = Math.max(200, stageSize.w - (isFullscreen ? 32 : 20));
  const availH = Math.max(200, stageSize.h - (isFullscreen ? 24 : 16));
  const fittedWidth = Math.min(availW, availH * aspect);
  const fittedHeight = fittedWidth / aspect;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden rounded-3xl border border-outline-variant/20',
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none bg-slate-950 p-4 sm:p-6'
          : 'bg-slate-950/90 p-3 sm:p-4'
      )}
    >
      {/* Top Preview Controls */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-full bg-primary/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-300">
            Scene {String(activeSceneIndex + 1).padStart(2, '0')} / {String(timeline.scenes.length).padStart(2, '0')}
          </span>
          <span className="max-w-[180px] truncate font-semibold text-white">
            {activeScene?.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-xl border border-slate-700 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setPreviewScope('full')}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                previewScope === 'full' ? 'bg-primary-container text-white' : 'text-slate-400 hover:text-white'
              )}
            >
              Full Video
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewScope('scene');
                if (activeScene) playerRef.current?.seekTo(activeScene.startFrame);
              }}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                previewScope === 'scene' ? 'bg-primary-container text-white' : 'text-slate-400 hover:text-white'
              )}
            >
              Scene Aktif
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Keluar fullscreen' : 'Fullscreen preview'}
            title={isFullscreen ? 'Keluar Fullscreen (ESC)' : 'Preview Fullscreen'}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Tutup' : 'Full'}</span>
          </button>
        </div>
      </div>

      {/* Auto-fitted Remotion Player Canvas */}
      <div
        ref={stageRef}
        className="my-3 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
      >
        <div
          className="overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/10"
          style={{ width: Math.round(fittedWidth), height: Math.round(fittedHeight) }}
        >
          <VideoRuntimeContext.Provider value={runtimeValue}>
            <Player
              ref={playerRef}
              component={MotionVideoComposition}
              inputProps={{ document: doc }}
              durationInFrames={timeline.totalFrames}
              compositionWidth={timeline.width}
              compositionHeight={timeline.height}
              fps={timeline.fps}
              initialFrame={Math.min(
                36,
                Math.max(0, Math.floor((timeline.scenes[0]?.durationInFrames ?? 60) * 0.4))
              )}
              inFrame={previewScope === 'scene' && activeScene ? activeScene.startFrame : undefined}
              outFrame={
                previewScope === 'scene' && activeScene
                  ? Math.max(activeScene.startFrame, activeScene.endFrame - 1)
                  : undefined
              }
              controls
              loop={previewScope === 'scene'}
              style={{ width: '100%', height: '100%' }}
              errorFallback={({ error }) => (
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-950 p-6 text-center text-xs text-red-300">
                  <p className="font-bold">Gagal memuat preview video</p>
                  <p className="mt-1 opacity-80">{error.message}</p>
                </div>
              )}
            />
          </VideoRuntimeContext.Provider>
        </div>
      </div>

      {/* Bottom Transport Controls */}
      <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-white">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={togglePlay}
            className="h-8 gap-1.5 rounded-xl bg-primary-container px-3 text-xs font-semibold text-white shadow-none hover:bg-primary"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </Button>
          <button
            type="button"
            onClick={restartPreview}
            aria-label="Ulangi dari awal"
            title="Ulangi dari awal"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-xs font-semibold text-slate-300">
            {formatTimecode(currentFrame / timeline.fps)} / {formatTimecode(timeline.totalDurationSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={activeSceneIndex <= 0}
            onClick={() => onSelectScene(activeSceneIndex - 1, true)}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={activeSceneIndex >= timeline.scenes.length - 1}
            onClick={() => onSelectScene(activeSceneIndex + 1, true)}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
