'use client';

import React from 'react';
import { createRoot } from 'react-dom/client';
import { Player, type PlayerRef } from '@remotion/player';
import { toBlob } from 'html-to-image';
import {
  VideoRuntimeContext,
} from '@/components/features/video/remotion/asset-context';
import { MotionVideoComposition } from '@/components/features/video/remotion/MotionVideoComposition';
import { getDeralyAssetProxyUrl, type VideoBrandOverlay } from '@/lib/video/brand-adapter';
import { compileVideoTimeline } from '@/lib/video/core/compiler';
import {
  extractDeralyAssetId,
  extractDeralyAssetIds,
  type MotionVideoDocument,
} from '@/schemas/motion-video';

export type BrowserRenderQuality = '540p' | '720p' | '1080p';

export interface BrowserRenderProgress {
  phase: 'preparing' | 'capturing' | 'encoding' | 'done' | 'error' | 'cancelled';
  progress: number;
  currentFrame: number;
  totalFrames: number;
  message: string;
  filename?: string;
  sizeMb?: number;
  mimeType?: string;
  error?: string;
}

export interface BrowserRenderResult {
  filename: string;
  sizeMb: number;
  mimeType: string;
  videoBlob: Blob;
  thumbnailBlob: Blob;
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function pickSupportedMimeType(hasAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser tidak mendukung MediaRecorder API. Gunakan Chrome/Edge terbaru.');
  }
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = hasAudio
    ? [
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm', ext: 'webm' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

function computeExportDimensions(
  docWidth: number,
  docHeight: number,
  quality: BrowserRenderQuality
): { width: number; height: number; exportFps: number } {
  const shortSideTarget = quality === '540p' ? 540 : quality === '720p' ? 720 : 1080;
  const exportFps = quality === '540p' ? 20 : quality === '720p' ? 24 : 30;
  const scale = Math.min(1, shortSideTarget / Math.max(1, Math.min(docWidth, docHeight)));
  const width = Math.max(2, Math.round((docWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.round((docHeight * scale) / 2) * 2);
  return { width, height, exportFps };
}

function slugifyName(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'deraly-video';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca aset gambar.'));
    reader.readAsDataURL(blob);
  });
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url, { credentials: 'same-origin' });
    if (!resp.ok) return null;
    const blob = await resp.blob();
    if (blob.type.startsWith('audio/') || blob.type.startsWith('video/')) return null;
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}

async function fetchAudioBuffer(url: string): Promise<ArrayBuffer | null> {
  try {
    const resp = await fetch(url, { credentials: 'same-origin' });
    if (!resp.ok) return null;
    return await resp.arrayBuffer();
  } catch {
    return null;
  }
}

async function waitForImagesLoaded(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // ignore
        }
      }
    })
  );
}

export function downloadRenderedBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export async function renderVideoInBrowser(params: {
  document: MotionVideoDocument;
  brand?: VideoBrandOverlay;
  quality: BrowserRenderQuality;
  signal?: AbortSignal;
  onProgress: (p: BrowserRenderProgress) => void;
}): Promise<BrowserRenderResult> {
  const { document: doc, brand, quality, signal, onProgress } = params;
  const timeline = compileVideoTimeline(doc);
  const { width, height, exportFps } = computeExportDimensions(
    timeline.width,
    timeline.height,
    quality
  );
  const hasAudioSources = Boolean(doc.audio?.voiceover?.src || doc.audio?.bgm?.src);
  const { mimeType, ext } = pickSupportedMimeType(hasAudioSources);
  const totalExportFrames = Math.max(1, Math.round(timeline.totalDurationSec * exportFps));
  const frameStepRatio = timeline.fps / exportFps;

  onProgress({
    phase: 'preparing',
    progress: 0.03,
    currentFrame: 0,
    totalFrames: totalExportFrames,
    message: `Menyiapkan aset Deraly & kanvas (${width}×${height} @ ${exportFps}fps)...`,
  });

  // Pre-inline all Deraly image assets & brand logo as same-origin data URLs (zero CORS taint)
  const assetOverrides: Record<string, string> = {};
  const assetIds = extractDeralyAssetIds(doc);
  await Promise.all(
    assetIds.map(async (id) => {
      const dataUrl = await fetchAsDataUrl(getDeralyAssetProxyUrl(id));
      if (dataUrl) assetOverrides[id] = dataUrl;
    })
  );

  let resolvedBrand: VideoBrandOverlay | undefined;
  if (brand && doc.config.showBrandOverlay !== false) {
    const logoDataUrl = brand.logoUrl ? await fetchAsDataUrl(brand.logoUrl) : null;
    resolvedBrand = {
      ...brand,
      logoUrl: logoDataUrl || brand.logoUrl,
    };
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-20000px';
  host.style.top = '0';
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;
  host.style.overflow = 'hidden';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  document.body.appendChild(host);

  const playerRef = React.createRef<PlayerRef>();
  const root = createRoot(host);
  const frameBlobs: Blob[] = [];

  try {
    root.render(
      React.createElement(
        VideoRuntimeContext.Provider,
        { value: { assetOverrides, brand: resolvedBrand } },
        React.createElement(Player, {
          ref: playerRef,
          component: MotionVideoComposition as unknown as React.ComponentType<Record<string, unknown>>,
          inputProps: { document: doc },
          durationInFrames: timeline.totalFrames,
          compositionWidth: timeline.width,
          compositionHeight: timeline.height,
          fps: timeline.fps,
          controls: false,
          autoPlay: false,
          style: { width: `${width}px`, height: `${height}px` },
        })
      )
    );

    if (document.fonts?.ready) await document.fonts.ready;
    await nextAnimationFrame();
    await nextAnimationFrame();
    await waitForImagesLoaded(host);
    await nextAnimationFrame();

    const captureTarget = host.firstElementChild as HTMLElement | null;
    if (!captureTarget || !playerRef.current) {
      throw new Error('Gagal menginisialisasi Remotion Player off-screen.');
    }

    for (let i = 0; i < totalExportFrames; i++) {
      if (signal?.aborted) throw new Error('CANCELLED');
      const sourceFrame = Math.min(timeline.totalFrames - 1, Math.round(i * frameStepRatio));
      playerRef.current.seekTo(sourceFrame);
      await nextAnimationFrame();
      await nextAnimationFrame();

      const blob = await toBlob(captureTarget, {
        width,
        height,
        pixelRatio: 1,
        cacheBust: false,
        type: 'image/jpeg',
        quality: quality === '540p' ? 0.84 : 0.9,
        backgroundColor: doc.config.background || '#0F172A',
      });
      if (!blob) throw new Error(`Gagal menangkap frame ke-${i + 1}.`);
      frameBlobs.push(blob);

      if (i % 4 === 0 || i === totalExportFrames - 1) {
        onProgress({
          phase: 'capturing',
          progress: 0.05 + ((i + 1) / totalExportFrames) * 0.67,
          currentFrame: i + 1,
          totalFrames: totalExportFrames,
          message: `Merender frame ${i + 1}/${totalExportFrames} (${Math.round(((i + 1) / totalExportFrames) * 100)}%)...`,
        });
      }
    }
  } finally {
    root.unmount();
    document.body.removeChild(host);
  }

  if (signal?.aborted) throw new Error('CANCELLED');

  onProgress({
    phase: 'encoding',
    progress: 0.74,
    currentFrame: 0,
    totalFrames: totalExportFrames,
    message: hasAudioSources
      ? `Menggabungkan audio & video ${ext.toUpperCase()}...`
      : `Mengemas video ${ext.toUpperCase()}...`,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  const videoStream = canvas.captureStream(exportFps);
  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  const scheduledSources: Array<{
    buffer: AudioBuffer;
    volume: number;
    loop: boolean;
    startOffsetSec: number;
  }> = [];

  if (hasAudioSources && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const bgmId = extractDeralyAssetId(doc.audio?.bgm?.src);
      if (bgmId) {
        const buf = await fetchAudioBuffer(getDeralyAssetProxyUrl(bgmId));
        if (buf) {
          const decoded = await audioCtx.decodeAudioData(buf.slice(0));
          scheduledSources.push({
            buffer: decoded,
            volume: doc.audio?.bgm?.volume ?? 0.3,
            loop: doc.audio?.bgm?.loop ?? true,
            startOffsetSec: 0,
          });
        }
      }
      const voId = extractDeralyAssetId(doc.audio?.voiceover?.src);
      if (voId) {
        const buf = await fetchAudioBuffer(getDeralyAssetProxyUrl(voId));
        if (buf) {
          const decoded = await audioCtx.decodeAudioData(buf.slice(0));
          scheduledSources.push({
            buffer: decoded,
            volume: doc.audio?.voiceover?.volume ?? 0.95,
            loop: false,
            startOffsetSec: Math.max(0, doc.audio?.voiceover?.startSec ?? 0),
          });
        }
      }

      if (scheduledSources.length > 0) {
        const dest = audioCtx.createMediaStreamDestination();
        combinedTracks.push(...dest.stream.getAudioTracks());
        if (audioCtx.state === 'suspended') await audioCtx.resume();
        const t0 = audioCtx.currentTime + 0.04;
        for (const item of scheduledSources) {
          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = item.buffer;
          srcNode.loop = item.loop;
          const gainNode = audioCtx.createGain();
          gainNode.gain.value = Math.max(0, Math.min(1.5, item.volume));
          srcNode.connect(gainNode);
          gainNode.connect(dest);
          srcNode.start(t0 + item.startOffsetSec);
          srcNode.stop(t0 + timeline.totalDurationSec + 0.3);
        }
      }
    } catch {
      if (audioCtx) {
        void audioCtx.close();
        audioCtx = null;
      }
    }
  }

  const outputStream = new MediaStream(combinedTracks);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(
    outputStream,
    mimeType
      ? {
          mimeType,
          videoBitsPerSecond:
            quality === '1080p' ? 5_500_000 : quality === '720p' ? 3_200_000 : 1_800_000,
          ...(scheduledSources.length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
        }
      : undefined
  );

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }));
    };
    recorder.onerror = () => reject(new Error('MediaRecorder gagal mengemas video.'));
  });

  const firstBmp = await createImageBitmap(frameBlobs[0]);
  ctx.drawImage(firstBmp, 0, 0, width, height);
  firstBmp.close();

  recorder.start(250);
  const frameIntervalMs = 1000 / exportFps;
  const startTime = performance.now();

  try {
    for (let i = 1; i < frameBlobs.length; i++) {
      if (signal?.aborted) {
        recorder.stop();
        throw new Error('CANCELLED');
      }
      const bmp = await createImageBitmap(frameBlobs[i]);
      const waitMs = startTime + i * frameIntervalMs - performance.now();
      if (waitMs > 2) await new Promise((r) => setTimeout(r, waitMs));
      ctx.drawImage(bmp, 0, 0, width, height);
      bmp.close();

      if (i % 6 === 0 || i === frameBlobs.length - 1) {
        onProgress({
          phase: 'encoding',
          progress: 0.74 + ((i + 1) / frameBlobs.length) * 0.25,
          currentFrame: i + 1,
          totalFrames: frameBlobs.length,
          message: `Mengemas video ${ext.toUpperCase()} (${Math.round(((i + 1) / frameBlobs.length) * 100)}%)...`,
        });
      }
    }
    await new Promise((r) => setTimeout(r, Math.ceil(frameIntervalMs * 2)));
    recorder.stop();
  } finally {
    if (audioCtx) void audioCtx.close();
  }

  const videoBlob = await recordingDone;
  videoStream.getTracks().forEach((t) => t.stop());
  outputStream.getTracks().forEach((t) => t.stop());

  const finalExt = videoBlob.type.includes('mp4') ? 'mp4' : ext;
  const filename = `${slugifyName(doc.meta.title)}-${quality}.${finalExt}`;
  const sizeMb = Number((videoBlob.size / (1024 * 1024)).toFixed(2));
  const showcaseIdx = Math.min(frameBlobs.length - 1, Math.round(frameBlobs.length * 0.12));
  const thumbnailBlob = frameBlobs[showcaseIdx] ?? frameBlobs[0];

  downloadRenderedBlob(videoBlob, filename);

  onProgress({
    phase: 'done',
    progress: 1,
    currentFrame: totalExportFrames,
    totalFrames: totalExportFrames,
    filename,
    sizeMb,
    mimeType: videoBlob.type,
    message: `Selesai! ${filename} (${sizeMb} MB) siap & diunduh.`,
  });

  return {
    filename,
    sizeMb,
    mimeType: videoBlob.type,
    videoBlob,
    thumbnailBlob,
  };
}
