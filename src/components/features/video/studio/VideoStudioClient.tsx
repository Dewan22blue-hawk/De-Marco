'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { PlayerRef } from '@remotion/player';
import {
  ArrowLeft,
  Eye,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { AssetPickerModal, type Asset } from '@/components/dashboard/assets/asset-picker-modal';
import { saveAssetMetadata } from '@/app/dashboard/assets/actions';
import {
  generateSceneAction,
  linkRenderedVideoAsset,
  updateVideoProject,
} from '@/app/dashboard/videos/actions';
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from '@/components/ui/alert-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import {
  renderVideoInBrowser,
  type BrowserRenderProgress,
  type BrowserRenderQuality,
  type BrowserRenderResult,
} from '@/lib/video/browser-render';
import {
  createDeralyDemoDocument,
  deriveVideoThemeFromBrandKit,
  mapDeralyBrandToVideoOverlay,
  type DeralyBrandKitInput,
  type DeralyOrganizationInput,
} from '@/lib/video/brand-adapter';
import {
  buildAutoSceneForDocument,
  createDefaultLayer,
  inferVisualTypeFromText,
  type SceneBriefState,
} from '@/lib/video/core/auto-scene-builder';
import { compileVideoTimeline } from '@/lib/video/core/compiler';
import { parseVideoJson } from '@/lib/video/core/parser';
import { validateVideoDocument } from '@/lib/video/core/validator';
import {
  toDeralyAssetRef,
  type MotionVideoDocument,
  type VideoLayer,
  type VideoScene,
} from '@/schemas/motion-video';
import { SceneBuilderPanel } from './SceneBuilderPanel';
import { SceneLayerList } from './SceneLayerList';
import { VideoInspectorPanel } from './VideoInspectorPanel';
import { VideoPreview } from './VideoPreview';
import { VideoRenderBar } from './VideoRenderBar';

interface VideoStudioClientProps {
  projectId: string;
  initialTitle: string;
  initialDocument: MotionVideoDocument;
  initialSceneBriefs: Record<string, SceneBriefState>;
  initialCampaignId: string;
  brandKit: DeralyBrandKitInput | null;
  organization: DeralyOrganizationInput | null;
  campaigns: Array<{ id: string; name: string }>;
}

export function VideoStudioClient({
  projectId,
  initialTitle,
  initialDocument,
  initialSceneBriefs,
  initialCampaignId,
  brandKit,
  organization,
  campaigns,
}: VideoStudioClientProps) {
  const [title, setTitle] = useState(initialTitle);
  const [doc, setDoc] = useState<MotionVideoDocument>(initialDocument);
  const [rawJson, setRawJson] = useState(() => JSON.stringify(initialDocument, null, 2));
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [sceneBriefs, setSceneBriefs] = useState<Record<string, SceneBriefState>>(() => {
    const out: Record<string, SceneBriefState> = { ...initialSceneBriefs };
    initialDocument.scenes.forEach((sc, idx) => {
      if (!out[sc.id]) {
        const inferred = inferVisualTypeFromText(sc.name || `Scene ${idx + 1}`, sc.subtitle || '');
        out[sc.id] = {
          title: sc.name || `Scene ${idx + 1}`,
          discussion: sc.subtitle || '',
          subtitle: sc.subtitle || '',
          visualType: inferred.visualType,
          remotionKind: inferred.remotionKind,
          imageFormat: inferred.imageFormat,
        };
      }
    });
    return out;
  });

  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    initialDocument.scenes[0]?.layers[0]?.id ?? null
  );
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [mobilePane, setMobilePane] = useState<'preview' | 'scenes' | 'inspector'>('preview');

  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);
  const [isSavingToAssets, setIsSavingToAssets] = useState(false);
  const [quality, setQuality] = useState<BrowserRenderQuality>('720p');
  const [renderProgress, setRenderProgress] = useState<BrowserRenderProgress | null>(null);
  const [lastRender, setLastRender] = useState<BrowserRenderResult | null>(null);

  const [pickerTarget, setPickerTarget] = useState<'layer-image' | 'audio-bgm' | 'audio-vo' | null>(
    null
  );
  const [notice, setNotice] = useState<{ title: string; description: string } | null>(null);
  const [pendingDeleteSceneIdx, setPendingDeleteSceneIdx] = useState<number | null>(null);

  const playerRef = useRef<PlayerRef | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const validation = useMemo(() => parseVideoJson(rawJson), [rawJson]);
  const timeline = useMemo(() => compileVideoTimeline(doc), [doc]);
  const activeScene = doc.scenes[activeSceneIndex] ?? doc.scenes[0];

  const brandOverlay = useMemo(
    () =>
      mapDeralyBrandToVideoOverlay({
        brandKit,
        organization,
        enabled: doc.config.showBrandOverlay !== false,
      }),
    [brandKit, organization, doc.config.showBrandOverlay]
  );

  const activeBrief: SceneBriefState = activeScene
    ? sceneBriefs[activeScene.id] ?? {
        title: activeScene.name || `Scene ${activeSceneIndex + 1}`,
        discussion: activeScene.subtitle || '',
        subtitle: activeScene.subtitle || '',
        visualType: 'remotion',
        remotionKind: 'auto',
        imageFormat: 'illustration',
      }
    : {
        title: '',
        discussion: '',
        subtitle: '',
        visualType: 'remotion',
        remotionKind: 'auto',
        imageFormat: 'illustration',
      };

  const updateDocument = useCallback((updater: (prev: MotionVideoDocument) => MotionVideoDocument) => {
    setDoc((prev) => {
      const next = updater(prev);
      const check = validateVideoDocument(next);
      const finalDoc = check.valid && check.data ? check.data : next;
      setRawJson(JSON.stringify(finalDoc, null, 2));
      return finalDoc;
    });
  }, []);

  const handleSave = async (saveVersion = false) => {
    if (!validation.valid) {
      setNotice({
        title: 'JSON Belum Valid',
        description: 'Perbaiki kesalahan validasi sebelum menyimpan proyek video.',
      });
      return;
    }
    setIsSaving(true);
    try {
      const nextDoc: MotionVideoDocument = {
        ...doc,
        meta: { ...doc.meta, title: title.trim() || doc.meta.title },
      };
      await updateVideoProject(projectId, {
        title: nextDoc.meta.title,
        document: nextDoc,
        sceneBriefs,
        campaignId: campaignId || null,
        saveVersion,
        changeNote: saveVersion ? 'Manual snapshot from Motion Studio' : undefined,
      });
      setDoc(nextDoc);
      setRawJson(JSON.stringify(nextDoc, null, 2));
      setNotice({
        title: 'Tersimpan',
        description: saveVersion
          ? 'Versi baru proyek video berhasil disimpan ke database.'
          : 'Perubahan proyek video berhasil disimpan.',
      });
    } catch (err) {
      setNotice({
        title: 'Gagal Menyimpan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectScene = useCallback(
    (index: number, seekPlayer = false) => {
      const clamped = Math.max(0, Math.min(index, timeline.scenes.length - 1));
      setActiveSceneIndex(clamped);
      const target = timeline.scenes[clamped];
      if (target) {
        setSelectedLayerId(target.layers[0]?.id ?? null);
        if (seekPlayer) {
          const showcase =
            target.startFrame + Math.min(36, Math.max(12, Math.floor(target.durationInFrames * 0.4)));
          playerRef.current?.seekTo(showcase);
        }
      }
    },
    [timeline.scenes]
  );

  const handleBriefChange = (patch: Partial<SceneBriefState>) => {
    if (!activeScene) return;
    setSceneBriefs((prev) => ({
      ...prev,
      [activeScene.id]: { ...(prev[activeScene.id] ?? activeBrief), ...patch },
    }));
  };

  const handleAutoBuildScene = (override?: Partial<SceneBriefState>) => {
    if (!activeScene) return;
    const merged = { ...activeBrief, ...override };
    const rebuilt = buildAutoSceneForDocument({
      document: doc,
      sceneIndex: activeSceneIndex,
      title: merged.title,
      discussion: merged.discussion,
      subtitle: merged.subtitle || activeScene.subtitle,
      visualType: merged.visualType,
      remotionKind: merged.remotionKind,
      imageFormat: merged.imageFormat,
      imageSrc: merged.imageSrc,
    });
    updateDocument((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) => (i === activeSceneIndex ? rebuilt : s)),
    }));
    setSelectedLayerId(rebuilt.layers[0]?.id ?? null);
  };

  const handleGenerateSceneWithAI = async () => {
    if (!activeScene) return;
    setIsGeneratingScene(true);
    try {
      const generated: VideoScene = await generateSceneAction({
        videoTitle: title || doc.meta.title,
        sceneId: activeScene.id,
        sceneIndex: activeSceneIndex,
        totalScenes: doc.scenes.length,
        sceneTitle: activeBrief.title || activeScene.name || `Scene ${activeSceneIndex + 1}`,
        discussion: activeBrief.discussion || activeScene.subtitle || activeBrief.title,
        durationSec: activeScene.duration,
        width: doc.config.width,
        height: doc.config.height,
        background: activeScene.background ?? doc.config.background,
        primaryColor: doc.theme.primary,
        accentColor: doc.theme.accent,
        textColor: doc.theme.text,
        animationStyle: doc.config.animationStyle,
      });
      updateDocument((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s, i) => (i === activeSceneIndex ? { ...generated, id: activeScene.id } : s)),
      }));
      setSelectedLayerId(generated.layers[0]?.id ?? null);
    } catch (err) {
      setNotice({
        title: 'AI Scene Generation Gagal',
        description:
          err instanceof Error
            ? err.message
            : 'Pastikan API Key Gemini sudah dikonfigurasi di AI Settings.',
      });
    } finally {
      setIsGeneratingScene(false);
    }
  };

  const handleAssetPicked = (asset: Asset) => {
    const ref = toDeralyAssetRef(asset.id);
    if (pickerTarget === 'audio-bgm') {
      updateDocument((prev) => ({
        ...prev,
        audio: { ...(prev.audio ?? {}), bgm: { src: ref, volume: 0.3, loop: true } },
      }));
    } else if (pickerTarget === 'audio-vo') {
      updateDocument((prev) => ({
        ...prev,
        audio: { ...(prev.audio ?? {}), voiceover: { src: ref, volume: 0.95, startSec: 0 } },
      }));
    } else if (pickerTarget === 'layer-image') {
      const targetLayer = activeScene?.layers.find((l) => l.id === selectedLayerId);
      if (targetLayer && targetLayer.type === 'image' && targetLayer.mediaType !== 'icon') {
        updateDocument((prev) => ({
          ...prev,
          scenes: prev.scenes.map((s, i) =>
            i === activeSceneIndex
              ? {
                  ...s,
                  layers: s.layers.map((l) =>
                    l.id === targetLayer.id && l.type === 'image' ? { ...l, src: ref } : l
                  ),
                }
              : s
          ),
        }));
      } else {
        handleBriefChange({ visualType: 'image', imageSrc: ref });
        handleAutoBuildScene({ visualType: 'image', imageSrc: ref });
      }
    }
    setPickerTarget(null);
  };

  const handleAddScene = () => {
    const newId = `scene-${Date.now().toString(36)}`;
    const firstLayer = createDefaultLayer('text', doc.config.width, doc.config.height);
    const nextScene: VideoScene = {
      id: newId,
      name: `Scene ${String(doc.scenes.length + 1).padStart(2, '0')}`,
      duration: 5,
      background: doc.config.background,
      subtitle: '',
      layers: [firstLayer],
      transition: { type: 'slide-push', duration: 15, direction: 'left' },
    };
    const insertIdx = activeSceneIndex + 1;
    updateDocument((prev) => {
      const list = [...prev.scenes];
      list.splice(insertIdx, 0, nextScene);
      return { ...prev, scenes: list };
    });
    setActiveSceneIndex(insertIdx);
    setSelectedLayerId(firstLayer.id);
  };

  const handleDuplicateScene = (idx: number) => {
    const target = doc.scenes[idx];
    if (!target) return;
    const cloned: VideoScene = {
      ...target,
      id: `scene-${Date.now().toString(36)}`,
      name: `${target.name || target.id} (Copy)`,
      layers: target.layers.map((l, i) => ({
        ...l,
        id: `layer-${Date.now().toString(36)}-${i}`,
      })),
    };
    updateDocument((prev) => {
      const list = [...prev.scenes];
      list.splice(idx + 1, 0, cloned);
      return { ...prev, scenes: list };
    });
    setActiveSceneIndex(idx + 1);
  };

  const confirmDeleteScene = () => {
    if (pendingDeleteSceneIdx === null || doc.scenes.length <= 1) return;
    const idx = pendingDeleteSceneIdx;
    updateDocument((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((_, i) => i !== idx),
    }));
    setActiveSceneIndex((curr) => Math.max(0, Math.min(curr, doc.scenes.length - 2)));
    setPendingDeleteSceneIdx(null);
  };

  const handleMoveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= doc.scenes.length) return;
    updateDocument((prev) => {
      const list = [...prev.scenes];
      const [moved] = list.splice(idx, 1);
      list.splice(target, 0, moved);
      return { ...prev, scenes: list };
    });
    setActiveSceneIndex(target);
  };

  const handleAddLayer = (type: VideoLayer['type']) => {
    const layer = createDefaultLayer(type, doc.config.width, doc.config.height);
    updateDocument((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) =>
        i === activeSceneIndex ? { ...s, layers: [...s.layers, layer] } : s
      ),
    }));
    setSelectedLayerId(layer.id);
  };

  const handleDeleteLayer = (layerId: string) => {
    updateDocument((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, i) =>
        i === activeSceneIndex && s.layers.length > 1
          ? { ...s, layers: s.layers.filter((l) => l.id !== layerId) }
          : s
      ),
    }));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'deraly-video'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const handleStartRender = async () => {
    if (!validation.valid || !validation.data) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLastRender(null);
    try {
      const result = await renderVideoInBrowser({
        document: validation.data,
        brand: brandOverlay,
        quality,
        signal: controller.signal,
        onProgress: setRenderProgress,
      });
      setLastRender(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'CANCELLED') {
        setRenderProgress({
          phase: 'cancelled',
          progress: 0,
          currentFrame: 0,
          totalFrames: 0,
          message: 'Rendering dibatalkan.',
        });
      } else {
        setRenderProgress({
          phase: 'error',
          progress: 0,
          currentFrame: 0,
          totalFrames: 0,
          message: 'Gagal merender video.',
          error: err instanceof Error ? err.message : 'Terjadi kesalahan browser render.',
        });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const handleSaveToAssetLibrary = async () => {
    if (!lastRender) return;
    setIsSavingToAssets(true);
    try {
      const supabase = createClient();
      const stamp = Date.now();
      const ext = lastRender.filename.split('.').pop() || 'webm';
      const videoPath = `videos/motion-${projectId}-${stamp}.${ext}`;
      const thumbPath = `videos/motion-${projectId}-${stamp}-thumb.jpg`;

      const { error: vidErr } = await supabase.storage
        .from('assets')
        .upload(videoPath, lastRender.videoBlob, {
          contentType: lastRender.mimeType || 'video/webm',
        });
      if (vidErr) throw vidErr;

      const videoAsset = await saveAssetMetadata({
        name: lastRender.filename,
        mime_type: lastRender.mimeType || 'video/webm',
        file_size: lastRender.videoBlob.size,
        storage_bucket: 'assets',
        storage_path: videoPath,
        asset_type: 'video',
        width: doc.config.width,
        height: doc.config.height,
        tags: ['motion-video', 'remotion'],
      });

      let thumbAssetId: string | null = null;
      const { error: thErr } = await supabase.storage
        .from('assets')
        .upload(thumbPath, lastRender.thumbnailBlob, { contentType: 'image/jpeg' });
      if (!thErr) {
        const thumbAsset = await saveAssetMetadata({
          name: `${title} (Thumbnail).jpg`,
          mime_type: 'image/jpeg',
          file_size: lastRender.thumbnailBlob.size,
          storage_bucket: 'assets',
          storage_path: thumbPath,
          asset_type: 'image',
          width: doc.config.width,
          height: doc.config.height,
          tags: ['motion-video', 'thumbnail'],
        });
        thumbAssetId = thumbAsset.id;
      }

      await linkRenderedVideoAsset(projectId, {
        renderedAssetId: videoAsset.id,
        thumbnailAssetId: thumbAssetId,
      });

      setNotice({
        title: 'Tersimpan ke Asset Library',
        description: `Video "${lastRender.filename}" berhasil disimpan ke Asset Library Deraly.`,
      });
    } catch (err) {
      setNotice({
        title: 'Gagal Upload ke Asset Library',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunggah video.',
      });
    } finally {
      setIsSavingToAssets(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[640px] flex-col gap-3">
      {/* Studio Top Bar */}
      <div className="clay-surface flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-outline-variant/20 px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href="/dashboard/videos"
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Library</span>
          </Link>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-9 max-w-xs rounded-xl text-sm font-bold"
            aria-label="Judul proyek video"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-1 lg:flex">
            <button
              type="button"
              onClick={() => setShowLeftPanel((v) => !v)}
              aria-label="Toggle panel kiri"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
            >
              {showLeftPanel ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowRightPanel((v) => !v)}
              aria-label="Toggle panel kanan"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
            >
              {showRightPanel ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isSaving}
            onClick={() => void handleSave(true)}
            className="h-9 gap-1.5 rounded-xl text-xs shadow-none"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan Versi
          </Button>
        </div>
      </div>

      {/* Mobile Pane Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-container-low p-1 lg:hidden">
        {(
          [
            { id: 'scenes', label: 'Scene & AI', icon: <Layers className="h-3.5 w-3.5" /> },
            { id: 'preview', label: 'Preview', icon: <Eye className="h-3.5 w-3.5" /> },
            { id: 'inspector', label: 'Inspector', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMobilePane(m.id)}
            className={cn(
              'flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold',
              mobilePane === m.id ? 'bg-primary-container text-white' : 'text-on-surface-variant'
            )}
          >
            {m.icon}
            {m.label}
          </button>
        ))}
      </div>

      {/* Main 3-Panel Studio Workspace */}
      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
        {/* Left Panel */}
        <div
          className={cn(
            'clay-surface min-h-0 w-full flex-col overflow-hidden rounded-3xl border border-outline-variant/20 lg:w-80 lg:shrink-0',
            mobilePane === 'scenes' ? 'flex' : 'hidden',
            showLeftPanel ? 'lg:flex' : 'lg:hidden'
          )}
        >
          <SceneBuilderPanel
            document={doc}
            activeSceneIndex={activeSceneIndex}
            brief={activeBrief}
            rawJson={rawJson}
            validation={validation}
            isGeneratingScene={isGeneratingScene}
            onBriefChange={handleBriefChange}
            onAutoBuildScene={() => handleAutoBuildScene()}
            onGenerateSceneWithAI={() => void handleGenerateSceneWithAI()}
            onOpenAssetPicker={() => setPickerTarget('layer-image')}
            onRawJsonChange={(next) => {
              setRawJson(next);
              const parsed = parseVideoJson(next);
              if (parsed.valid && parsed.data) setDoc(parsed.data);
            }}
            onLoadDemo={() => {
              const demo = createDeralyDemoDocument({
                brandKit,
                organization,
                width: doc.config.width,
                height: doc.config.height,
              });
              setDoc(demo);
              setRawJson(JSON.stringify(demo, null, 2));
              setActiveSceneIndex(0);
              setSelectedLayerId(demo.scenes[0]?.layers[0]?.id ?? null);
            }}
            onExportJson={handleExportJson}
          />
          <SceneLayerList
            timeline={timeline}
            activeSceneIndex={activeSceneIndex}
            selectedLayerId={selectedLayerId}
            onSelectScene={handleSelectScene}
            onAddScene={handleAddScene}
            onDuplicateScene={handleDuplicateScene}
            onDeleteScene={(idx) => setPendingDeleteSceneIdx(idx)}
            onMoveScene={handleMoveScene}
            onSelectLayer={setSelectedLayerId}
            onAddLayer={handleAddLayer}
            onDeleteLayer={handleDeleteLayer}
          />
        </div>

        {/* Center Stage */}
        <div className={cn('min-h-0 flex-1 flex-col', mobilePane === 'preview' ? 'flex' : 'hidden lg:flex')}>
          <VideoPreview
            document={doc}
            brandOverlay={brandOverlay}
            timeline={timeline}
            activeSceneIndex={activeSceneIndex}
            playerRef={playerRef}
            onSelectScene={handleSelectScene}
          />
        </div>

        {/* Right Panel */}
        <div
          className={cn(
            'clay-surface min-h-0 w-full flex-col overflow-hidden rounded-3xl border border-outline-variant/20 lg:w-80 lg:shrink-0',
            mobilePane === 'inspector' ? 'flex' : 'hidden',
            showRightPanel ? 'lg:flex' : 'lg:hidden'
          )}
        >
          <VideoInspectorPanel
            document={doc}
            brandName={brandOverlay.name}
            activeSceneIndex={activeSceneIndex}
            selectedLayerId={selectedLayerId}
            campaigns={campaigns}
            campaignId={campaignId}
            onCampaignChange={setCampaignId}
            onUpdateDocument={updateDocument}
            onOpenAssetPicker={setPickerTarget}
            onSyncBrandKit={() => {
              const t = deriveVideoThemeFromBrandKit(brandKit);
              updateDocument((prev) => ({
                ...prev,
                config: { ...prev.config, background: t.background, showBrandOverlay: true },
                theme: { ...prev.theme, primary: t.primary, accent: t.accent, text: t.text, font: t.font },
              }));
            }}
          />
        </div>
      </div>

      {/* Bottom Render Bar */}
      <VideoRenderBar
        timeline={timeline}
        isValid={validation.valid}
        quality={quality}
        renderProgress={renderProgress}
        hasRenderedResult={Boolean(lastRender)}
        isSavingToAssets={isSavingToAssets}
        onChangeQuality={setQuality}
        onStartRender={() => void handleStartRender()}
        onCancelRender={() => abortRef.current?.abort()}
        onSaveToAssetLibrary={() => void handleSaveToAssetLibrary()}
        onExportJson={handleExportJson}
      />

      {/* Shared AssetPickerModal (image or audio) */}
      <AssetPickerModal
        isOpen={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelectAsset={handleAssetPicked}
        assetTypeFilter={pickerTarget === 'layer-image' ? 'image' : 'audio'}
        title={
          pickerTarget === 'audio-bgm'
            ? 'Pilih Background Music (Audio)'
            : pickerTarget === 'audio-vo'
              ? 'Pilih Voiceover (Audio)'
              : 'Pilih Gambar dari Asset Library'
        }
      />

      {/* Confirm Delete Scene */}
      <AlertModal
        open={pendingDeleteSceneIdx !== null}
        onOpenChange={(open) => !open && setPendingDeleteSceneIdx(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Hapus Scene?</AlertModalTitle>
            <AlertModalDescription>
              Scene yang dihapus tidak dapat dikembalikan kecuali Anda memiliki snapshot versi sebelumnya.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction onClick={confirmDeleteScene} className="bg-error hover:bg-error/90">
              Hapus Scene
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      {/* General Notice Modal */}
      <AlertModal open={notice !== null} onOpenChange={(open) => !open && setNotice(null)}>
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>{notice?.title}</AlertModalTitle>
            <AlertModalDescription>{notice?.description}</AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalAction onClick={() => setNotice(null)}>Mengerti</AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
