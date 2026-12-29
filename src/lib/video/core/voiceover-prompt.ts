import type { MotionVideoDocument } from '@/schemas/motion-video';
import { sanitizeNaturalCopy } from './auto-scene-builder';
import { compileVideoTimeline } from './compiler';
import { formatTimecode } from './timeline';

export type VoiceoverTone = 'energetic' | 'warm-edu' | 'professional';

const TONE_DESCRIPTIONS: Record<
  VoiceoverTone,
  { label: string; direction: string; pacingWpm: string }
> = {
  energetic: {
    label: 'Enerjik Reels / TikTok',
    direction: 'Cerah, antusias, artikulasi tajam, tempo cepat-natural',
    pacingWpm: '150–165 kata/menit',
  },
  'warm-edu': {
    label: 'Informatif & Hangat',
    direction: 'Ramah, jelas, tempo sedang nyaman diikuti',
    pacingWpm: '135–150 kata/menit',
  },
  professional: {
    label: 'Profesional & Meyakinkan',
    direction: 'Tenang, berwibawa, jernih ala narator brand modern',
    pacingWpm: '125–140 kata/menit',
  },
};

export const VOICEOVER_TONES: Array<{ id: VoiceoverTone; label: string }> = [
  { id: 'energetic', label: TONE_DESCRIPTIONS.energetic.label },
  { id: 'warm-edu', label: TONE_DESCRIPTIONS['warm-edu'].label },
  { id: 'professional', label: TONE_DESCRIPTIONS.professional.label },
];

export function generateVoiceoverGuidePrompt(params: {
  document: MotionVideoDocument;
  brandName: string;
  tone?: VoiceoverTone;
}): {
  fullPrompt: string;
  cleanScript: string;
  totalDurationSec: number;
  wordCount: number;
} {
  const { document: doc, brandName, tone = 'energetic' } = params;
  const timeline = compileVideoTimeline(doc);
  const toneInfo = TONE_DESCRIPTIONS[tone];
  const cleanScript = doc.scenes
    .map((sc) => sanitizeNaturalCopy(sc.subtitle?.trim() || sc.name?.trim() || ''))
    .filter(Boolean)
    .join('\n\n');
  const wordCount = cleanScript.split(/\s+/).filter(Boolean).length;

  const sceneLines = timeline.scenes.map((sc, idx) => {
    const startTc = formatTimecode(sc.startFrame / Math.max(1, timeline.fps));
    const endTc = formatTimecode(sc.endFrame / Math.max(1, timeline.fps));
    const line = sanitizeNaturalCopy(sc.subtitle?.trim() || sc.name || `Bagian ${idx + 1}`);
    const dur = Number(Math.max(0.5, sc.durationInFrames / Math.max(1, timeline.fps)).toFixed(1));
    return `- [${startTc} – ${endTc}] (${dur} dtk) ${sc.name}: "${line}"`;
  });

  const fullPrompt = [
    `ACUAN VOICEOVER (MP3) — "${doc.meta.title}"`,
    `Brand: ${brandName}`,
    `Durasi Total: ${timeline.totalDurationSec.toFixed(1)} detik (${timeline.scenes.length} scene, ${wordCount} kata)`,
    `Gaya Suara: ${toneInfo.label} — ${toneInfo.direction} (${toneInfo.pacingWpm})`,
    ``,
    `TIMECODE PER SCENE:`,
    ...sceneLines,
    ``,
    `NASKAH BERSIH SIAP PASTE KE TTS:`,
    cleanScript,
  ].join('\n');

  return {
    fullPrompt,
    cleanScript,
    totalDurationSec: timeline.totalDurationSec,
    wordCount,
  };
}
