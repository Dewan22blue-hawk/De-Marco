'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Mic, Music, Palette, Sliders, Subtitles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import { FontPicker } from '@/components/ui/font-picker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { DERALY_PALETTE_PRESETS, VIDEO_FORMAT_PRESETS } from '@/lib/video/brand-adapter';
import { ANIMATION_STYLE_DESCRIPTIONS } from '@/lib/video/core/scene-prompt';
import {
  generateVoiceoverGuidePrompt,
  VOICEOVER_TONES,
  type VoiceoverTone,
} from '@/lib/video/core/voiceover-prompt';
import {
  ANIMATION_PRESETS,
  ANIMATION_STYLES,
  CHART_VARIANTS,
  DIAGRAM_VARIANTS,
  ICON_NAMES,
  SHAPE_KINDS,
  TRANSITION_PRESETS,
  type AnimationPreset,
  type AnimationStyleId,
  type MotionVideoDocument,
  type SubtitleStyleId,
  type TransitionPreset,
  type VideoLayer,
  type VideoScene,
} from '@/schemas/motion-video';

interface VideoInspectorPanelProps {
  document: MotionVideoDocument;
  brandName: string;
  activeSceneIndex: number;
  selectedLayerId: string | null;
  campaigns: Array<{ id: string; name: string }>;
  campaignId: string;
  onCampaignChange: (id: string) => void;
  onUpdateDocument: (updater: (doc: MotionVideoDocument) => MotionVideoDocument) => void;
  onOpenAssetPicker: (target: 'layer-image' | 'audio-bgm' | 'audio-vo') => void;
  onSyncBrandKit: () => void;
}

export function VideoInspectorPanel({
  document: doc,
  brandName,
  activeSceneIndex,
  selectedLayerId,
  campaigns,
  campaignId,
  onCampaignChange,
  onUpdateDocument,
  onOpenAssetPicker,
  onSyncBrandKit,
}: VideoInspectorPanelProps) {
  const [tab, setTab] = useState<'scene' | 'audio' | 'theme'>('scene');
  const [voiceTone, setVoiceTone] = useState<VoiceoverTone>('energetic');
  const [copiedMode, setCopiedMode] = useState<'script' | 'full' | null>(null);

  const scene: VideoScene | undefined = doc.scenes[activeSceneIndex];
  const selectedLayer: VideoLayer | undefined = scene?.layers.find((l) => l.id === selectedLayerId);

  const voGuide = useMemo(
    () => generateVoiceoverGuidePrompt({ document: doc, brandName, tone: voiceTone }),
    [doc, brandName, voiceTone]
  );

  const patchScene = (updater: (s: VideoScene) => VideoScene) => {
    onUpdateDocument((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s, idx) => (idx === activeSceneIndex ? updater(s) : s)),
    }));
  };

  const patchLayer = (updater: (l: VideoLayer) => VideoLayer) => {
    if (!selectedLayerId) return;
    patchScene((s) => ({
      ...s,
      layers: s.layers.map((l) => (l.id === selectedLayerId ? updater(l) : l)),
    }));
  };

  const copyText = async (mode: 'script' | 'full') => {
    const text = mode === 'script' ? voGuide.cleanScript : voGuide.fullPrompt;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="grid grid-cols-3 gap-1 border-b border-outline-variant/20 bg-surface-container-low/60 p-1.5">
        {(
          [
            { id: 'scene', label: 'Layer', icon: <Sliders className="h-3.5 w-3.5" /> },
            { id: 'audio', label: 'Audio', icon: <Music className="h-3.5 w-3.5" /> },
            { id: 'theme', label: 'Tema', icon: <Palette className="h-3.5 w-3.5" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition-colors',
              tab === t.id
                ? 'bg-surface text-primary-container shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {tab === 'scene' && scene ? (
          <>
            <div className="space-y-2.5 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="text-xs font-bold text-on-surface">Scene {activeSceneIndex + 1}</div>
              <Input
                value={scene.name ?? ''}
                onChange={(e) => patchScene((s) => ({ ...s, name: e.target.value }))}
                placeholder="Nama scene..."
                className="h-9 rounded-xl text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-on-surface-variant">Durasi (dtk)</span>
                  <Input
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={120}
                    value={scene.duration}
                    onChange={(e) =>
                      patchScene((s) => ({
                        ...s,
                        duration: Math.max(0.5, Math.min(120, Number(e.target.value) || 1)),
                      }))
                    }
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-on-surface-variant">Background</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={scene.background ?? doc.config.background}
                      onChange={(e) => patchScene((s) => ({ ...s, background: e.target.value }))}
                      className="h-9 w-9 cursor-pointer rounded-xl border border-outline-variant/30 bg-surface p-0.5"
                    />
                    <Input
                      value={scene.background ?? doc.config.background}
                      onChange={(e) => patchScene((s) => ({ ...s, background: e.target.value }))}
                      className="h-9 rounded-xl font-mono text-[10.5px]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-on-surface-variant">Transisi</span>
                  <CustomSelect
                    value={scene.transition?.type ?? 'fade'}
                    onChange={(val) =>
                      patchScene((s) => ({
                        ...s,
                        transition: {
                          type: val as TransitionPreset,
                          duration: s.transition?.duration ?? 15,
                          direction: s.transition?.direction ?? 'left',
                        },
                      }))
                    }
                    options={TRANSITION_PRESETS.map((tr) => ({ value: tr, label: tr }))}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10.5px] font-medium text-on-surface-variant">Frame</span>
                  <Input
                    type="number"
                    min={0}
                    max={45}
                    value={scene.transition?.duration ?? 15}
                    onChange={(e) =>
                      patchScene((s) => ({
                        ...s,
                        transition: {
                          type: s.transition?.type ?? 'fade',
                          duration: Math.max(0, Math.min(45, Number(e.target.value) || 0)),
                          direction: s.transition?.direction ?? 'left',
                        },
                      }))
                    }
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <span className="flex items-center gap-1 text-[10.5px] font-medium text-on-surface-variant">
                  <Subtitles className="h-3 w-3" /> Subtitle Karaoke Scene
                </span>
                <Textarea
                  rows={2}
                  value={scene.subtitle ?? ''}
                  onChange={(e) => patchScene((s) => ({ ...s, subtitle: e.target.value || undefined }))}
                  placeholder="Kalimat narasi scene ini..."
                  className="min-h-[56px] rounded-xl text-xs"
                />
              </div>
            </div>

            {selectedLayer ? (
              <div className="space-y-3 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
                <div className="text-xs font-bold text-primary-container">
                  Layer: {selectedLayer.type.toUpperCase()} ({selectedLayer.id})
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[10.5px] text-on-surface-variant">X (px)</span>
                    <Input
                      type="number"
                      value={selectedLayer.position.x}
                      onChange={(e) =>
                        patchLayer((l) => ({
                          ...l,
                          position: { ...l.position, x: Number(e.target.value) || 0 },
                        }))
                      }
                      className="h-8 rounded-xl text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10.5px] text-on-surface-variant">Y (px)</span>
                    <Input
                      type="number"
                      value={selectedLayer.position.y}
                      onChange={(e) =>
                        patchLayer((l) => ({
                          ...l,
                          position: { ...l.position, y: Number(e.target.value) || 0 },
                        }))
                      }
                      className="h-8 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[10.5px] font-semibold text-on-surface-variant">Animasi Masuk</span>
                  <CustomSelect
                    value={selectedLayer.animation?.in ?? 'fade-in'}
                    onChange={(val) =>
                      patchLayer((l) => ({
                        ...l,
                        animation: {
                          in: val as AnimationPreset,
                          duration: l.animation?.duration ?? 20,
                          delay: l.animation?.delay ?? 0,
                        },
                      }))
                    }
                    options={ANIMATION_PRESETS.map((p) => ({ value: p, label: p }))}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={240}
                      value={selectedLayer.animation?.duration ?? 20}
                      onChange={(e) =>
                        patchLayer((l) => ({
                          ...l,
                          animation: {
                            in: l.animation?.in ?? 'fade-in',
                            duration: Math.max(1, Number(e.target.value) || 20),
                            delay: l.animation?.delay ?? 0,
                          },
                        }))
                      }
                      placeholder="Durasi"
                      className="h-8 rounded-xl text-xs"
                    />
                    <Input
                      type="number"
                      min={0}
                      max={300}
                      value={selectedLayer.animation?.delay ?? 0}
                      onChange={(e) =>
                        patchLayer((l) => ({
                          ...l,
                          animation: {
                            in: l.animation?.in ?? 'fade-in',
                            duration: l.animation?.duration ?? 20,
                            delay: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      placeholder="Delay"
                      className="h-8 rounded-xl text-xs"
                    />
                  </div>
                </div>

                {selectedLayer.type === 'text' ? (
                  <div className="space-y-2">
                    <Textarea
                      rows={3}
                      value={selectedLayer.text}
                      onChange={(e) =>
                        patchLayer((l) => (l.type === 'text' ? { ...l, text: e.target.value } : l))
                      }
                      className="min-h-[68px] rounded-xl text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        min={14}
                        max={200}
                        value={selectedLayer.style?.fontSize ?? 52}
                        onChange={(e) =>
                          patchLayer((l) =>
                            l.type === 'text'
                              ? { ...l, style: { ...(l.style ?? {}), fontSize: Number(e.target.value) || 52 } }
                              : l
                          )
                        }
                        className="h-8 rounded-xl text-xs"
                      />
                      <input
                        type="color"
                        value={selectedLayer.style?.color ?? doc.theme.text}
                        onChange={(e) =>
                          patchLayer((l) =>
                            l.type === 'text'
                              ? { ...l, style: { ...(l.style ?? {}), color: e.target.value } }
                              : l
                          )
                        }
                        className="h-8 w-full cursor-pointer rounded-xl border border-outline-variant/30 p-0.5"
                      />
                    </div>
                  </div>
                ) : null}

                {selectedLayer.type === 'shape' ? (
                  <CustomSelect
                    value={selectedLayer.shape}
                    onChange={(val) =>
                      patchLayer((l) => (l.type === 'shape' ? { ...l, shape: val as typeof l.shape } : l))
                    }
                    options={SHAPE_KINDS.map((k) => ({ value: k, label: k }))}
                  />
                ) : null}

                {selectedLayer.type === 'image' ? (
                  <div className="space-y-2">
                    <CustomSelect
                      value={selectedLayer.mediaType}
                      onChange={(val) =>
                        patchLayer((l) =>
                          l.type === 'image'
                            ? {
                                ...l,
                                mediaType: val as 'image' | 'icon' | 'video-background',
                                iconName: val === 'icon' ? l.iconName ?? 'sparkles' : l.iconName,
                              }
                            : l
                        )
                      }
                      options={[
                        { value: 'icon', label: 'Built-in SVG Icon' },
                        { value: 'image', label: 'Gambar (Asset Library)' },
                        { value: 'video-background', label: 'Video (Asset Library)' },
                      ]}
                    />
                    {selectedLayer.mediaType === 'icon' ? (
                      <CustomSelect
                        value={selectedLayer.iconName ?? 'sparkles'}
                        onChange={(val) =>
                          patchLayer((l) =>
                            l.type === 'image' ? { ...l, iconName: val as typeof l.iconName } : l
                          )
                        }
                        options={ICON_NAMES.map((ic) => ({ value: ic, label: ic }))}
                      />
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOpenAssetPicker('layer-image')}
                        className="h-9 w-full rounded-xl text-xs shadow-none"
                      >
                        Pilih dari Asset Library Deraly
                      </Button>
                    )}
                  </div>
                ) : null}

                {selectedLayer.type === 'diagram' ? (
                  <CustomSelect
                    value={selectedLayer.variant}
                    onChange={(val) =>
                      patchLayer((l) => (l.type === 'diagram' ? { ...l, variant: val as typeof l.variant } : l))
                    }
                    options={DIAGRAM_VARIANTS.map((v) => ({ value: v, label: v }))}
                  />
                ) : null}

                {selectedLayer.type === 'chart' ? (
                  <div className="space-y-2">
                    <CustomSelect
                      value={selectedLayer.variant}
                      onChange={(val) =>
                        patchLayer((l) => (l.type === 'chart' ? { ...l, variant: val as typeof l.variant } : l))
                      }
                      options={CHART_VARIANTS.map((v) => ({ value: v, label: v }))}
                    />
                    <Input
                      value={selectedLayer.title ?? ''}
                      onChange={(e) =>
                        patchLayer((l) => (l.type === 'chart' ? { ...l, title: e.target.value } : l))
                      }
                      placeholder="Judul grafik..."
                      className="h-8 rounded-xl text-xs"
                    />
                  </div>
                ) : null}

                {selectedLayer.type === 'code' ? (
                  <Textarea
                    rows={5}
                    value={selectedLayer.code}
                    onChange={(e) =>
                      patchLayer((l) => (l.type === 'code' ? { ...l, code: e.target.value } : l))
                    }
                    className="min-h-[100px] rounded-xl font-mono text-[11px]"
                  />
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}

        {tab === 'audio' ? (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
                <Mic className="h-3.5 w-3.5 text-primary-container" />
                Voiceover (Asset Library)
              </div>
              {doc.audio?.voiceover?.src ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-surface p-2 text-xs">
                    <span className="truncate font-mono text-[10px] text-on-surface">
                      {doc.audio.voiceover.src}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus voiceover"
                      onClick={() =>
                        onUpdateDocument((prev) => ({
                          ...prev,
                          audio: { ...(prev.audio ?? {}), voiceover: undefined },
                        }))
                      }
                      className="rounded-lg p-1 text-error hover:bg-error-container"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-on-surface-variant">
                    <span>Volume</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={doc.audio.voiceover.volume ?? 0.95}
                      onChange={(e) =>
                        onUpdateDocument((prev) => ({
                          ...prev,
                          audio: {
                            ...(prev.audio ?? {}),
                            voiceover: prev.audio?.voiceover
                              ? { ...prev.audio.voiceover, volume: Number(e.target.value) }
                              : undefined,
                          },
                        }))
                      }
                      className="flex-1"
                    />
                  </div>
                </div>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenAssetPicker('audio-vo')}
                className="h-9 w-full rounded-xl text-xs shadow-none"
              >
                Pilih Audio Voiceover
              </Button>
            </div>

            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
                <Music className="h-3.5 w-3.5 text-primary-container" />
                Background Music (BGM)
              </div>
              {doc.audio?.bgm?.src ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-surface p-2 text-xs">
                    <span className="truncate font-mono text-[10px] text-on-surface">
                      {doc.audio.bgm.src}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus BGM"
                      onClick={() =>
                        onUpdateDocument((prev) => ({
                          ...prev,
                          audio: { ...(prev.audio ?? {}), bgm: undefined },
                        }))
                      }
                      className="rounded-lg p-1 text-error hover:bg-error-container"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-on-surface-variant">
                    <span>Volume</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={doc.audio.bgm.volume ?? 0.3}
                      onChange={(e) =>
                        onUpdateDocument((prev) => ({
                          ...prev,
                          audio: {
                            ...(prev.audio ?? {}),
                            bgm: prev.audio?.bgm
                              ? { ...prev.audio.bgm, volume: Number(e.target.value) }
                              : undefined,
                          },
                        }))
                      }
                      className="flex-1"
                    />
                  </div>
                </div>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenAssetPicker('audio-bgm')}
                className="h-9 w-full rounded-xl text-xs shadow-none"
              >
                Pilih Audio BGM
              </Button>
            </div>

            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="text-xs font-bold text-on-surface">Panduan Naskah Voiceover</div>
              <CustomSelect
                value={voiceTone}
                onChange={(val) => setVoiceTone(val as VoiceoverTone)}
                options={VOICEOVER_TONES.map((t) => ({ value: t.id, label: t.label }))}
              />
              <p className="text-[11px] text-on-surface-variant">
                {voGuide.wordCount} kata • Target ~{voGuide.totalDurationSec.toFixed(1)} detik
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyText('script')}
                  className="h-8 gap-1 rounded-xl text-[11px] shadow-none"
                >
                  {copiedMode === 'script' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Salin Naskah
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyText('full')}
                  className="h-8 gap-1 rounded-xl text-[11px] shadow-none"
                >
                  {copiedMode === 'full' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Timecode
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'theme' ? (
          <div className="space-y-3">
            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="text-xs font-bold text-on-surface">Format &amp; Gaya</div>
              <CustomSelect
                value={`${doc.config.width}x${doc.config.height}`}
                onChange={(val) => {
                  const found = VIDEO_FORMAT_PRESETS.find((f) => `${f.width}x${f.height}` === val);
                  if (!found) return;
                  onUpdateDocument((prev) => ({
                    ...prev,
                    config: { ...prev.config, width: found.width, height: found.height },
                  }));
                }}
                options={VIDEO_FORMAT_PRESETS.map((f) => ({
                  value: `${f.width}x${f.height}`,
                  label: `${f.label} (${f.width}×${f.height})`,
                }))}
              />
              <CustomSelect
                value={doc.config.animationStyle}
                onChange={(val) =>
                  onUpdateDocument((prev) => ({
                    ...prev,
                    config: { ...prev.config, animationStyle: val as AnimationStyleId },
                  }))
                }
                options={ANIMATION_STYLES.map((s) => ({
                  value: s,
                  label: ANIMATION_STYLE_DESCRIPTIONS[s].label,
                }))}
              />
              <CustomSelect
                value={doc.config.subtitleStyle}
                onChange={(val) =>
                  onUpdateDocument((prev) => ({
                    ...prev,
                    config: { ...prev.config, subtitleStyle: val as SubtitleStyleId },
                  }))
                }
                options={[
                  { value: 'karaoke', label: 'Subtitle: Karaoke Highlight' },
                  { value: 'classic', label: 'Subtitle: Classic Bar' },
                  { value: 'off', label: 'Subtitle: Nonaktif' },
                ]}
              />
              <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-on-surface">
                <input
                  type="checkbox"
                  checked={doc.config.showBrandOverlay}
                  onChange={(e) =>
                    onUpdateDocument((prev) => ({
                      ...prev,
                      config: { ...prev.config, showBrandOverlay: e.target.checked },
                    }))
                  }
                  className="rounded border-outline-variant"
                />
                Tampilkan Header &amp; Footer Brand Kit
              </label>
            </div>

            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface">Palet &amp; Font</span>
                <button
                  type="button"
                  onClick={onSyncBrandKit}
                  className="text-[11px] font-semibold text-primary-container hover:underline"
                >
                  Sinkron Brand Kit
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DERALY_PALETTE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onUpdateDocument((prev) => ({
                        ...prev,
                        config: { ...prev.config, background: p.background },
                        theme: { ...prev.theme, primary: p.primary, accent: p.accent, text: p.text },
                      }))
                    }
                    className="flex items-center justify-between rounded-xl border border-outline-variant/20 bg-surface p-2 text-left text-[11px] font-semibold text-on-surface hover:border-primary"
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="flex gap-1">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.primary }} />
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.accent }} />
                    </span>
                  </button>
                ))}
              </div>
              <FontPicker
                value={doc.theme.font}
                onChange={(font) =>
                  onUpdateDocument((prev) => ({ ...prev, theme: { ...prev.theme, font } }))
                }
                options={['Plus Jakarta Sans', 'Inter', 'Poppins', 'Montserrat', 'Outfit']}
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low/60 p-3">
              <div className="text-xs font-bold text-on-surface">Campaign Terhubung</div>
              <CustomSelect
                value={campaignId}
                onChange={onCampaignChange}
                placeholder="Tanpa Campaign"
                options={[
                  { value: '', label: 'Tanpa Campaign' },
                  ...campaigns.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
