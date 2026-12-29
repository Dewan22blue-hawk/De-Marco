'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Film,
  Loader2,
  Palette,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  createVideoProject,
  generateOutlineAction,
} from '@/app/dashboard/videos/actions';
import {
  AlertModal,
  AlertModalAction,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from '@/components/ui/alert-modal';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { clearDesignBrief, readDesignBrief } from '@/lib/design/content-brief';
import { cn } from '@/lib/utils';
import {
  createDeralyDemoDocument,
  DERALY_PALETTE_PRESETS,
  deriveVideoThemeFromBrandKit,
  VIDEO_FORMAT_PRESETS,
  type DeralyBrandKitInput,
  type DeralyOrganizationInput,
} from '@/lib/video/brand-adapter';
import {
  buildAutoRemotionScene,
  type SceneBriefState,
} from '@/lib/video/core/auto-scene-builder';
import { ANIMATION_STYLE_DESCRIPTIONS } from '@/lib/video/core/scene-prompt';
import {
  ANIMATION_STYLES,
  type AnimationStyleId,
  type MotionVideoDocument,
  type SubtitleStyleId,
} from '@/schemas/motion-video';

interface VideoSetupClientProps {
  brandKit: DeralyBrandKitInput | null;
  organization: DeralyOrganizationInput | null;
  campaigns: Array<{ id: string; name: string }>;
}

export function VideoSetupClient({
  brandKit,
  organization,
  campaigns,
}: VideoSetupClientProps) {
  const router = useRouter();
  const initialTheme = deriveVideoThemeFromBrandKit(brandKit);

  const [title, setTitle] = useState(
    `Konten Video ${brandKit?.name || organization?.name || 'Deraly'}`
  );
  const [topic, setTopic] = useState('');
  const [sceneCount, setSceneCount] = useState(4);
  const [formatKey, setFormatKey] = useState('1080x1920');
  const [animationStyle, setAnimationStyle] = useState<AnimationStyleId>('tech-dynamic');
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleId>('karaoke');
  const [showBrandOverlay, setShowBrandOverlay] = useState(true);
  const [campaignId, setCampaignId] = useState('');
  const [contentId, setContentId] = useState<string | null>(null);

  const [bgColor, setBgColor] = useState(initialTheme.background);
  const [primaryColor, setPrimaryColor] = useState(initialTheme.primary);
  const [accentColor, setAccentColor] = useState(initialTheme.accent);
  const [textColor, setTextColor] = useState(initialTheme.text);

  const [isCreating, setIsCreating] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notice, setNotice] = useState<{ title: string; description: string } | null>(null);

  const briefChecked = useRef(false);
  useEffect(() => {
    if (briefChecked.current) return;
    briefChecked.current = true;
    const brief = readDesignBrief();
    if (!brief) return;
    clearDesignBrief();
    if (brief.title?.trim()) setTitle(brief.title.trim());
    if (brief.body?.trim()) setTopic(`${brief.title || ''}\n${brief.body}`.trim());
    if (brief.campaign_id) setCampaignId(brief.campaign_id);
    if (brief.content_id) setContentId(brief.content_id);
    if (brief.content_type === 'reel' || brief.content_type === 'story') {
      setFormatKey('1080x1920');
    }
  }, []);

  const selectedFormat =
    VIDEO_FORMAT_PRESETS.find((f) => `${f.width}x${f.height}` === formatKey) ??
    VIDEO_FORMAT_PRESETS[0];

  const handleStartFromDemo = async () => {
    setIsCreating(true);
    try {
      const demo = createDeralyDemoDocument({
        brandKit,
        organization,
        width: selectedFormat.width,
        height: selectedFormat.height,
        title: title.trim() || undefined,
      });
      demo.config.animationStyle = animationStyle;
      demo.config.subtitleStyle = subtitleStyle;
      demo.config.showBrandOverlay = showBrandOverlay;
      demo.config.background = bgColor;
      demo.theme = {
        ...demo.theme,
        primary: primaryColor,
        accent: accentColor,
        text: textColor,
      };
      const res = await createVideoProject({
        title: demo.meta.title,
        document: demo,
        campaignId: campaignId || null,
        contentId,
        brandId: brandKit?.id || null,
      });
      router.push(`/dashboard/videos/${res.project.id}`);
    } catch (err) {
      setNotice({
        title: 'Gagal Membuat Proyek',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleGenerateWithAI = async () => {
    if (!topic.trim()) {
      setNotice({
        title: 'Topik Wajib Diisi',
        description: 'Tuliskan topik atau brief singkat video agar AI dapat menyusun storyboard.',
      });
      return;
    }
    setIsGenerating(true);
    try {
      const outline = await generateOutlineAction({
        topic: topic.trim(),
        sceneCount,
        animationStyle,
        aspectRatio: selectedFormat.ratio,
      });

      const sceneBriefs: Record<string, SceneBriefState> = {};
      const scenes = outline.scenes.map((sc, idx) => {
        const id = `scene-${String(idx + 1).padStart(2, '0')}`;
        sceneBriefs[id] = {
          title: sc.title,
          discussion: sc.discussion,
          subtitle: sc.subtitle,
          visualType: sc.visualType,
          remotionKind: sc.remotionKind ?? 'auto',
          imageFormat: sc.imageFormat ?? 'illustration',
          imagePrompt: sc.imagePrompt,
        };
        return buildAutoRemotionScene({
          id,
          index: idx,
          title: sc.title,
          discussion: sc.discussion,
          subtitle: sc.subtitle,
          duration: sc.duration,
          visualType: 'remotion',
          remotionKind: sc.remotionKind ?? 'auto',
          imageFormat: sc.imageFormat ?? 'illustration',
          width: selectedFormat.width,
          height: selectedFormat.height,
          background: bgColor,
          primary: primaryColor,
          accent: accentColor,
          text: textColor,
          animationStyle,
        });
      });

      const doc: MotionVideoDocument = {
        version: '1.0',
        meta: {
          title: outline.videoTitle || title.trim() || 'Motion Video Deraly',
          category: 'marketing',
          description: topic.trim().slice(0, 200),
        },
        config: {
          width: selectedFormat.width,
          height: selectedFormat.height,
          fps: 30,
          background: bgColor,
          animationStyle,
          subtitleStyle,
          showBrandOverlay,
        },
        theme: {
          font: initialTheme.font,
          primary: primaryColor,
          accent: accentColor,
          text: textColor,
        },
        scenes,
        output: { format: 'mp4', codec: 'h264' },
      };

      const res = await createVideoProject({
        title: doc.meta.title,
        document: doc,
        sceneBriefs,
        campaignId: campaignId || null,
        contentId,
        brandId: brandKit?.id || null,
      });
      router.push(`/dashboard/videos/${res.project.id}`);
    } catch (err) {
      setNotice({
        title: 'AI Storyboard Gagal',
        description:
          err instanceof Error
            ? err.message
            : 'Periksa API Key Gemini di AI Settings atau klik "Mulai dari Template Demo".',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="clay-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-outline-variant/20 p-5">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/videos"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-outline-variant/30 bg-surface-container-low px-3.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>
          <div>
            <h1 className="flex items-center gap-2 text-headline-sm font-bold text-on-surface">
              <Film className="h-5 w-5 text-primary-container" />
              Buat Motion Video Baru
            </h1>
            <p className="text-xs text-on-surface-variant">
              Terhubung ke Brand Kit: <strong>{brandKit?.name || organization?.name || 'Deraly'}</strong>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Form */}
        <div className="clay-surface space-y-5 rounded-3xl border border-outline-variant/20 p-6 lg:col-span-7">
          <div className="space-y-2">
            <label className="text-sm font-bold text-on-surface">Judul Video</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: 3 Cara Meningkatkan Brand Awareness"
              className="rounded-2xl"
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
              <Wand2 className="h-4 w-4 text-primary-container" />
              Brief / Topik untuk AI Storyboard
            </label>
            <Textarea
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ceritakan ide video, target audiens, poin penting, dan ajakan bertindak (CTA)..."
              className="rounded-2xl"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-bold text-on-surface">Format Rasio</label>
              <CustomSelect
                value={formatKey}
                onChange={setFormatKey}
                options={VIDEO_FORMAT_PRESETS.map((f) => ({
                  value: `${f.width}x${f.height}`,
                  label: `${f.label} (${f.width}×${f.height})`,
                }))}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold text-on-surface">Jumlah Scene</label>
              <CustomSelect
                value={String(sceneCount)}
                onChange={(val) => setSceneCount(Number(val))}
                options={[3, 4, 5, 6, 7].map((n) => ({
                  value: String(n),
                  label: `${n} Scene (~${n * 5} detik)`,
                }))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-on-surface">Gaya Animasi</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ANIMATION_STYLES.map((styleId) => {
                const info = ANIMATION_STYLE_DESCRIPTIONS[styleId];
                const active = animationStyle === styleId;
                return (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => setAnimationStyle(styleId)}
                    className={cn(
                      'rounded-2xl border p-3 text-left transition-all',
                      active
                        ? 'border-primary-container bg-primary-container/10 ring-1 ring-primary-container'
                        : 'border-outline-variant/20 bg-surface-container-low hover:bg-surface-container'
                    )}
                  >
                    <div className="text-xs font-bold text-on-surface">{info.label}</div>
                    <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                      {info.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Brand & Palette Settings */}
        <div className="space-y-5 lg:col-span-5">
          <div className="clay-surface space-y-4 rounded-3xl border border-outline-variant/20 p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
              <Palette className="h-4 w-4 text-primary-container" />
              Palet Warna &amp; Subtitle
            </div>

            <div className="grid grid-cols-2 gap-2">
              {DERALY_PALETTE_PRESETS.map((p) => {
                const active = bgColor === p.background && accentColor === p.accent;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setBgColor(p.background);
                      setPrimaryColor(p.primary);
                      setAccentColor(p.accent);
                      setTextColor(p.text);
                    }}
                    className={cn(
                      'flex items-center justify-between rounded-2xl border p-2.5 text-left text-xs font-semibold',
                      active
                        ? 'border-primary-container bg-primary-container/10 text-on-surface'
                        : 'border-outline-variant/20 bg-surface-container-low text-on-surface-variant'
                    )}
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="flex gap-1">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.primary }} />
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.accent }} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface">Gaya Subtitle</label>
              <CustomSelect
                value={subtitleStyle}
                onChange={(val) => setSubtitleStyle(val as SubtitleStyleId)}
                options={[
                  { value: 'karaoke', label: 'Karaoke Highlight (Reels/TikTok)' },
                  { value: 'classic', label: 'Classic Bar' },
                  { value: 'off', label: 'Tanpa Subtitle' },
                ]}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface">Campaign (Opsional)</label>
              <CustomSelect
                value={campaignId}
                onChange={setCampaignId}
                placeholder="Tanpa Campaign"
                options={[
                  { value: '', label: 'Tanpa Campaign' },
                  ...campaigns.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-on-surface">
              <input
                type="checkbox"
                checked={showBrandOverlay}
                onChange={(e) => setShowBrandOverlay(e.target.checked)}
                className="rounded border-outline-variant"
              />
              Tampilkan Header Logo &amp; Footer Brand Kit di Video
            </label>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={isGenerating || isCreating}
              onClick={() => void handleGenerateWithAI()}
              className="clay-button-neural flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyusun Storyboard AI...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate dengan AI Deraly
                </>
              )}
            </button>

            <Button
              type="button"
              variant="outline"
              disabled={isGenerating || isCreating}
              isLoading={isCreating}
              onClick={() => void handleStartFromDemo()}
              className="h-12 w-full gap-2 rounded-2xl text-sm font-semibold shadow-none"
            >
              Mulai dari Template Demo
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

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
