import {
  motionVideoSchema,
  videoSceneSchema,
  type AnimationStyleId,
  type MotionVideoDocument,
  type VideoScene,
} from '@/schemas/motion-video';
import {
  inferVisualTypeFromText,
  sanitizeNaturalCopy,
  type RemotionVisualKind,
  type SceneImageFormat,
  type SceneVisualType,
} from './auto-scene-builder';
import { stripJsonCodeFences } from './parser';
import type { VideoValidationIssue } from './validator';

export interface VideoOutlineScenePlan {
  title: string;
  discussion: string;
  subtitle: string;
  duration: number;
  visualType: SceneVisualType;
  remotionKind?: RemotionVisualKind;
  imageFormat?: SceneImageFormat;
  imagePrompt?: string;
}

export interface VideoOutlineParseResult {
  valid: boolean;
  videoTitle?: string;
  scenes?: VideoOutlineScenePlan[];
  errors: VideoValidationIssue[];
}

export interface SingleSceneParseResult {
  valid: boolean;
  scene?: VideoScene;
  subtitleText?: string;
  fullDocument?: MotionVideoDocument;
  errors: VideoValidationIssue[];
}

export const ANIMATION_STYLE_DESCRIPTIONS: Record<
  AnimationStyleId,
  { label: string; tagline: string; recommendedAnims: string; recommendedTransition: string }
> = {
  'tech-dynamic': {
    label: 'Tech Dynamic',
    tagline: 'Grid dot parallax, glow aksen bergerak, data pulse diagram & spring halus',
    recommendedAnims: 'kinetic-typography, mask-rise, spring-up, animated-border, blur-reveal',
    recommendedTransition: 'slide-push / zoom-blur',
  },
  'kinetic-energetic': {
    label: 'Kinetic Energetic',
    tagline: 'Enerjik ala Reels/TikTok dengan pop-bounce, floating orbs & highlight cepat',
    recommendedAnims: 'pop-bounce, kinetic-typography, word-highlight, scale-in',
    recommendedTransition: 'zoom-blur / slide-push',
  },
  neubrutalism: {
    label: 'Neubrutalism Bold',
    tagline: 'Outline hitam tebal, shadow keras, warna flat cerah berkarakter',
    recommendedAnims: 'pop-bounce, scale-in, word-highlight, animated-border',
    recommendedTransition: 'slide-push / wipe',
  },
  'minimalist-editorial': {
    label: 'Minimalist Editorial',
    tagline: 'Elegan ala Keynote: spotlight lembut, mask-rise & blur-reveal bersih',
    recommendedAnims: 'mask-rise, blur-reveal, fade-in, slide-up',
    recommendedTransition: 'fade / zoom',
  },
  'dark-glitch': {
    label: 'Dark Glitch AI',
    tagline: 'Cyber & AI deep-dive dengan grid scanline, glitch-in & terminal typing',
    recommendedAnims: 'glitch-in, typewriter, animated-border, shape-reveal',
    recommendedTransition: 'wipe / zoom-blur',
  },
};

export function generateOutlinePromptText(params: {
  topic: string;
  sceneCount: number;
  animationStyle: AnimationStyleId;
  aspectRatioLabel: string;
  brandName: string;
  tagline?: string;
  primaryColor: string;
  accentColor: string;
}): string {
  const styleInfo = ANIMATION_STYLE_DESCRIPTIONS[params.animationStyle];
  return [
    `Kamu adalah Creative Director video pendek (${params.aspectRatioLabel}) untuk brand ${params.brandName}.`,
    params.tagline ? `Tagline: "${params.tagline}"` : '',
    `Palet warna resmi: Primary ${params.primaryColor}, Accent ${params.accentColor}.`,
    `Gaya visual: ${styleInfo.label} (${styleInfo.tagline}).`,
    ``,
    `Buatkan outline JSON tepat ${params.sceneCount} scene untuk topik:`,
    params.topic.trim() || '[TULIS TOPIK VIDEO]',
    ``,
    `Aturan wajib:`,
    `1. Jangan tulis label meta seperti "Hook:", "Intro:", "Kesimpulan:", "CTA:" di title/subtitle.`,
    `2. Setiap scene wajib memiliki: title, discussion, subtitle (8-15 kata spoken-style), duration (4-8 detik), visualType ("remotion"|"image").`,
    `3. Output HANYA JSON valid: { "videoTitle": "...", "scenes": [...] }.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function parseOutlineJson(rawJson: string): VideoOutlineParseResult {
  const cleaned = stripJsonCodeFences(rawJson);
  if (!cleaned) {
    return { valid: false, errors: [{ path: 'root', message: 'JSON Outline masih kosong.' }] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      valid: false,
      errors: [
        {
          path: 'syntax',
          message: `JSON Outline tidak valid (${err instanceof Error ? err.message : 'sintaks error'}).`,
        },
      ],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      errors: [{ path: 'root', message: 'Format JSON harus objek { "videoTitle", "scenes": [...] }.' }],
    };
  }

  const root = parsed as Record<string, unknown>;
  const rawScenes = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root.scenes)
      ? root.scenes
      : null;

  if (!rawScenes || rawScenes.length === 0) {
    return {
      valid: false,
      errors: [{ path: 'scenes', message: 'Array "scenes" wajib ada minimal 1 scene.' }],
    };
  }

  const scenes: VideoOutlineScenePlan[] = [];
  rawScenes.slice(0, 12).forEach((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    const title = sanitizeNaturalCopy(String(rec.title ?? rec.name ?? '').trim());
    if (!title) return;
    const subtitle = sanitizeNaturalCopy(String(rec.subtitle ?? title).trim()) || title;
    const discussion = String(rec.discussion ?? subtitle).trim();
    const durationNum = Number(rec.duration);
    const duration = Number.isFinite(durationNum)
      ? Math.max(2, Math.min(30, Math.round(durationNum * 2) / 2))
      : 5;
    const inferred = inferVisualTypeFromText(title, discussion);
    const rawVisualType = String(rec.visualType ?? '').toLowerCase();
    const visualType: SceneVisualType =
      rawVisualType === 'image' ? 'image' : rawVisualType === 'remotion' ? 'remotion' : inferred.visualType;

    const rawKind = String(rec.remotionKind ?? '').toLowerCase();
    const remotionKind: RemotionVisualKind =
      rawKind === 'diagram' || rawKind === 'chart' || rawKind === 'code' || rawKind === 'typography'
        ? rawKind
        : inferred.remotionKind;

    const rawFormat = String(rec.imageFormat ?? '').toLowerCase();
    const imageFormat: SceneImageFormat =
      rawFormat === 'png-cutout' ? 'png-cutout' : rawFormat === 'illustration' ? 'illustration' : inferred.imageFormat;

    scenes.push({
      title,
      discussion,
      subtitle,
      duration,
      visualType,
      remotionKind,
      imageFormat,
      imagePrompt: typeof rec.imagePrompt === 'string' ? rec.imagePrompt : undefined,
    });
  });

  if (scenes.length === 0) {
    return {
      valid: false,
      errors: [{ path: 'scenes', message: 'Tidak ada scene valid ditemukan di JSON.' }],
    };
  }

  return {
    valid: true,
    videoTitle: typeof root.videoTitle === 'string' ? root.videoTitle.trim() : undefined,
    scenes,
    errors: [],
  };
}

export function parseSingleSceneJson(
  rawJson: string,
  fallbackSceneId: string
): SingleSceneParseResult {
  const cleaned = stripJsonCodeFences(rawJson);
  if (!cleaned) {
    return { valid: false, errors: [{ path: 'root', message: 'JSON scene masih kosong.' }] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      valid: false,
      errors: [
        {
          path: 'syntax',
          message: `JSON tidak valid (${err instanceof Error ? err.message : 'sintaks error'}).`,
        },
      ],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: [{ path: 'root', message: 'Format JSON harus berupa objek.' }] };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version === '1.0' && Array.isArray(obj.scenes)) {
    const fullCheck = motionVideoSchema.safeParse(obj);
    if (fullCheck.success) {
      return { valid: true, fullDocument: fullCheck.data, errors: [] };
    }
    return {
      valid: false,
      errors: fullCheck.error.issues.map((i) => ({
        path: i.path.join('.') || 'root',
        message: i.message,
      })),
    };
  }

  const candidate =
    obj.scene && typeof obj.scene === 'object' && !Array.isArray(obj.scene)
      ? ({ ...(obj.scene as Record<string, unknown>) } as Record<string, unknown>)
      : ({ ...obj } as Record<string, unknown>);

  if (!candidate.id || typeof candidate.id !== 'string') {
    candidate.id = fallbackSceneId;
  }

  const check = videoSceneSchema.safeParse(candidate);
  if (!check.success) {
    return {
      valid: false,
      errors: check.error.issues.map((i) => ({
        path: i.path.join('.') || 'scene',
        message: i.message,
      })),
    };
  }

  const sanitizedScene: VideoScene = {
    ...check.data,
    name: check.data.name ? sanitizeNaturalCopy(check.data.name) : check.data.name,
    subtitle: check.data.subtitle ? sanitizeNaturalCopy(check.data.subtitle) : check.data.subtitle,
    layers: check.data.layers.map((layer) =>
      layer.type === 'text' ? { ...layer, text: sanitizeNaturalCopy(layer.text) || layer.text } : layer
    ),
  };

  return {
    valid: true,
    scene: sanitizedScene,
    subtitleText: sanitizedScene.subtitle,
    errors: [],
  };
}
