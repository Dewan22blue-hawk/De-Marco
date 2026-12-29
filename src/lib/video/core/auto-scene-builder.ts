import type {
  AnimationPreset,
  AnimationStyleId,
  ICON_NAMES,
  MotionVideoDocument,
  TransitionPreset,
  VideoLayer,
  VideoScene,
} from '@/schemas/motion-video';

type IconName = (typeof ICON_NAMES)[number];

export type SceneVisualType = 'remotion' | 'image';
export type SceneImageFormat = 'illustration' | 'png-cutout';
export type RemotionVisualKind = 'auto' | 'diagram' | 'chart' | 'code' | 'typography';

export interface SceneBriefState {
  title: string;
  discussion: string;
  subtitle: string;
  visualType: SceneVisualType;
  remotionKind: RemotionVisualKind;
  imageFormat: SceneImageFormat;
  imagePrompt?: string;
  imageSrc?: string;
}

const IMAGE_KEYWORDS =
  /\b(png|cutout|cut-out|transparan|transparent|foto|photo|ilustrasi|illustration|karakter|character|maskot|mascot|produk|product|mockup|potret|portrait|gambar|image|orang|manusia|3d render|3d object)\b/i;

const PNG_CUTOUT_KEYWORDS =
  /\b(png|cutout|cut-out|transparan|transparent|tanpa background|no background|isolated)\b/i;

const CODE_KEYWORDS =
  /\b(code|kode|coding|python|javascript|typescript|terminal|cli|bash|json|api|script|sql|html|css|syntax)\b/i;

const CHART_KEYWORDS =
  /\b(chart|grafik|statistik|stat|persen|%|perbandingan|metrik|metric|angka|pertumbuhan|growth|score|skor|akurasi|benchmark|ranking|vs\.?)\b/i;

const DIAGRAM_KEYWORDS =
  /\b(diagram|alur|flow|flowchart|arsitektur|architecture|pipeline|tahap|langkah|step|proses|process|mekanisme|workflow|skema|hubungan|koneksi|cara kerja|->|→)\b/i;

export function sanitizeNaturalCopy(raw: string): string {
  if (!raw) return '';
  let text = raw.trim();

  text = text
    .replace(
      /^(?:\[|\(|【)\s*(?:hook|opening|intro|pembukaan|pendahuluan|isi|masalah|problem|solusi|solution|penjelasan|pembahasan|contoh|demo|kesimpulan|penutup|closing|outro|cta|call\s*to\s*action|scene\s*\d*|slide\s*\d*|bagian\s*\d*)\s*(?:\]|\)|】)\s*[:\-–—|]*\s*/gi,
      ''
    )
    .replace(
      /\s*(?:\[|\(|【)\s*(?:hook|opening|intro|pembukaan|pendahuluan|kesimpulan|penutup|closing|outro|cta|call\s*to\s*action)\s*(?:\]|\)|】)\s*$/gi,
      ''
    );

  for (let i = 0; i < 2; i++) {
    const next = text.replace(
      /^(?:scene\s*\d+|slide\s*\d+|bagian\s*\d+|tahap\s*\d+|hook|opening|intro|pembukaan|pendahuluan|latar\s*belakang|isi\s*materi|isi|masalah|problem|solusi|solution|penjelasan|pembahasan|contoh\s*kasus|contoh|demo|kesimpulan\s*(?:&|dan)?\s*cta|kesimpulan|rangkuman|penutup\s*(?:&|dan)?\s*cta|penutup|closing|outro|call\s*to\s*action|cta)\s*(?:[:\-–—|]|(?=\s+[A-Z]))\s*/i,
      ''
    );
    if (next === text) break;
    text = next.trim();
  }

  return text.trim();
}

export function inferVisualTypeFromText(
  title: string,
  discussion: string
): {
  visualType: SceneVisualType;
  imageFormat: SceneImageFormat;
  remotionKind: Exclude<RemotionVisualKind, 'auto'>;
} {
  const combined = `${title} ${discussion}`.trim();
  const wantsPng = PNG_CUTOUT_KEYWORDS.test(combined);
  const wantsImage = wantsPng || IMAGE_KEYWORDS.test(combined);
  const wantsCode = CODE_KEYWORDS.test(combined);
  const wantsChart = CHART_KEYWORDS.test(combined);
  const wantsDiagram = DIAGRAM_KEYWORDS.test(combined);

  const remotionKind: Exclude<RemotionVisualKind, 'auto'> = wantsCode
    ? 'code'
    : wantsChart
      ? 'chart'
      : wantsDiagram
        ? 'diagram'
        : 'typography';

  return {
    visualType: wantsImage ? 'image' : 'remotion',
    imageFormat: wantsPng ? 'png-cutout' : 'illustration',
    remotionKind,
  };
}

function pickIconForTopic(text: string): IconName {
  const lower = text.toLowerCase();
  if (/(ai|otak|brain|neural|llm|nlp|embedding|cerdas|model)/.test(lower)) return 'brain';
  if (/(kode|code|python|js|program|dev|terminal|script)/.test(lower)) return 'code';
  if (/(database|server|sql|data|simpan)/.test(lower)) return 'database';
  if (/(cpu|chip|prosesor|hardware|mesin|komputer|teknologi)/.test(lower)) return 'cpu';
  if (/(cepat|boost|mulai|energi|kilat|otomatis|auto|cta|daftar|promo)/.test(lower)) return 'zap';
  if (/(jaringan|network|koneksi|global|web|internet|online|digital)/.test(lower)) return 'network';
  if (/(layer|arsitektur|struktur|komponen|sistem|modul)/.test(lower)) return 'layers';
  if (/(cek|check|benar|tips|selesai|hasil|solusi|keunggulan|akurat)/.test(lower)) return 'check';
  if (/(panah|lanjut|next|alur|step|langkah|proses)/.test(lower)) return 'arrow-right';
  return 'sparkles';
}

function getStylePresetBundle(style: AnimationStyleId): {
  titleAnim: AnimationPreset;
  visualAnim: AnimationPreset;
  transition: TransitionPreset;
} {
  switch (style) {
    case 'kinetic-energetic':
      return { titleAnim: 'kinetic-typography', visualAnim: 'pop-bounce', transition: 'zoom-blur' };
    case 'minimalist-editorial':
      return { titleAnim: 'mask-rise', visualAnim: 'fade-in', transition: 'fade' };
    case 'neubrutalism':
      return { titleAnim: 'pop-bounce', visualAnim: 'scale-in', transition: 'slide-push' };
    case 'dark-glitch':
      return { titleAnim: 'glitch-in', visualAnim: 'shape-reveal', transition: 'wipe' };
    case 'tech-dynamic':
    default:
      return { titleAnim: 'mask-rise', visualAnim: 'spring-up', transition: 'slide-push' };
  }
}

function extractDiagramNodes(title: string, discussion: string) {
  const cleaned = discussion.trim();
  let items: string[] = [];

  if (/(?:->|→|=>)/.test(cleaned)) {
    items = cleaned
      .split(/\s*(?:->|→|=>)\s*/)
      .map((s) => s.replace(/^[\d.\-*•\s]+/, '').replace(/[.;]+$/, '').trim())
      .filter((s) => s.length >= 2)
      .slice(0, 4);
  } else if (/[,;•\n]/.test(cleaned)) {
    items = cleaned
      .split(/[,;•\n]+/)
      .map((s) => s.replace(/^[\d.\-*•\s]+/, '').replace(/[.;]+$/, '').trim())
      .filter((s) => s.length >= 2 && s.length <= 40)
      .slice(0, 4);
  }

  if (items.length < 2) {
    items = ['Input', 'Proses', 'Hasil'];
  }

  return items.map((label, idx) => ({
    id: `n${idx + 1}`,
    label: label.length > 22 ? `${label.slice(0, 20)}…` : label,
    sublabel: idx === 0 ? 'Tahap 1' : idx === items.length - 1 ? 'Output' : `Tahap ${idx + 1}`,
    highlight: idx === Math.floor(items.length / 2),
  }));
}

function extractChartData(discussion: string, primary: string, accent: string) {
  const matches = Array.from(
    discussion.matchAll(/([A-Za-z][A-Za-z0-9\s/-]{1,18}?)\s+(\d{1,3}(?:[.,]\d+)?)\s*(%|x|jt|rb)?/gi)
  );
  if (matches.length >= 2) {
    return matches.slice(0, 4).map((m, idx) => ({
      label: m[1].trim(),
      value: Number(m[2].replace(',', '.')) || 0,
      suffix: m[3] || '',
      color: idx === matches.length - 1 ? accent : idx === 0 ? '#64748B' : primary,
    }));
  }
  return [
    { label: 'Manual', value: 38, suffix: '%', color: '#64748B' },
    { label: 'Terstruktur', value: 74, suffix: '%', color: primary },
    { label: 'Optimal', value: 94, suffix: '%', color: accent },
  ];
}

export function getImageSlotSpec(
  width: number,
  height: number,
  imageFormat: SceneImageFormat
): { width: number; height: number; aspectLabel: string; pixelLabel: string } {
  if (imageFormat === 'png-cutout') {
    const side = Math.round(Math.min(width, height) * 0.56);
    return {
      width: side,
      height: side,
      aspectLabel: '1:1 Transparan',
      pixelLabel: `${side}×${side}px`,
    };
  }
  const isPortrait = height > width;
  const w = Math.round(width * 0.84);
  const h = Math.round(isPortrait ? height * 0.36 : height * 0.52);
  return {
    width: w,
    height: h,
    aspectLabel: isPortrait ? '4:3 Landscape' : '16:9 Wide',
    pixelLabel: `${w}×${h}px`,
  };
}

export function buildAutoRemotionScene(params: {
  id: string;
  index: number;
  title: string;
  discussion: string;
  subtitle: string;
  duration: number;
  visualType: SceneVisualType;
  remotionKind: RemotionVisualKind;
  imageFormat: SceneImageFormat;
  imageSrc?: string;
  width: number;
  height: number;
  background: string;
  primary: string;
  accent: string;
  text: string;
  animationStyle: AnimationStyleId;
}): VideoScene {
  const {
    id,
    title,
    discussion,
    subtitle,
    duration,
    visualType,
    remotionKind,
    imageFormat,
    imageSrc,
    width,
    height,
    background,
    primary,
    accent,
    text,
    animationStyle,
  } = params;

  const cleanTitle = sanitizeNaturalCopy(title) || `Scene ${params.index + 1}`;
  const cleanSubtitle = sanitizeNaturalCopy(subtitle) || cleanTitle;
  const bundle = getStylePresetBundle(animationStyle);
  const cx = Math.round(width / 2);
  const isPortrait = height > width;
  const contentW = Math.round(width * 0.86);
  const titleY = isPortrait ? 380 : Math.round(height * 0.25);
  const visualY = isPortrait ? 930 : Math.round(height * 0.62);

  const inferred = inferVisualTypeFromText(cleanTitle, discussion);
  const effectiveKind = remotionKind === 'auto' ? inferred.remotionKind : remotionKind;

  const layers: VideoLayer[] = [
    {
      id: `${id}-title`,
      type: 'text',
      text: cleanTitle,
      position: { x: cx, y: titleY },
      style: {
        fontSize: isPortrait ? 58 : 46,
        fontWeight: 800,
        color: text,
        align: 'center',
        maxWidth: contentW,
      },
      animation: { in: bundle.titleAnim, duration: 22, delay: 4 },
    },
  ];

  if (visualType === 'image' && imageSrc) {
    const slot = getImageSlotSpec(width, height, imageFormat);
    layers.push({
      id: `${id}-img`,
      type: 'image',
      mediaType: 'image',
      src: imageSrc,
      position: { x: cx, y: visualY },
      size: { width: slot.width, height: slot.height },
      style: {
        borderRadius: imageFormat === 'png-cutout' ? 0 : 24,
        objectFit: imageFormat === 'png-cutout' ? 'contain' : 'cover',
        shadow: true,
      },
      animation: { in: imageFormat === 'png-cutout' ? 'pop-bounce' : 'image-reveal', duration: 24, delay: 10 },
    });
  } else if (effectiveKind === 'diagram') {
    layers.push({
      id: `${id}-diagram`,
      type: 'diagram',
      variant: 'process',
      position: { x: cx, y: visualY },
      size: { width: contentW, height: isPortrait ? 280 : 230 },
      nodes: extractDiagramNodes(cleanTitle, discussion),
      animation: { in: bundle.visualAnim, duration: 24, delay: 12 },
    });
  } else if (effectiveKind === 'chart') {
    layers.push({
      id: `${id}-chart`,
      type: 'chart',
      variant: 'bar',
      title: cleanTitle,
      position: { x: cx, y: visualY + 20 },
      size: { width: contentW, height: isPortrait ? 430 : 330 },
      data: extractChartData(discussion, primary, accent),
      animation: { in: bundle.visualAnim, duration: 28, delay: 12 },
    });
  } else if (effectiveKind === 'code') {
    layers.push({
      id: `${id}-code`,
      type: 'code',
      variant: 'editor',
      language: 'ts',
      filename: 'workflow.ts',
      typing: true,
      code:
        discussion.trim().length > 12 && /[\n;={}]/.test(discussion)
          ? discussion.trim().slice(0, 260)
          : `// ${cleanTitle}\nconst result = await generateContent({\n  brand: "active",\n  consistent: true,\n});`,
      position: { x: cx, y: visualY + 10 },
      size: { width: contentW, height: isPortrait ? 380 : 300 },
      style: { theme: 'dark', fontSize: 22, accentColor: accent },
      animation: { in: 'slide-up', duration: 24, delay: 10 },
    });
  } else {
    layers.push({
      id: `${id}-icon`,
      type: 'image',
      mediaType: 'icon',
      iconName: pickIconForTopic(`${cleanTitle} ${discussion}`),
      position: { x: cx, y: visualY - (isPortrait ? 80 : 40) },
      size: { width: 150, height: 150 },
      style: { color: accent },
      animation: { in: 'pop-bounce', duration: 20, delay: 8 },
    });
    if (discussion.trim() && discussion.trim() !== cleanTitle) {
      layers.push({
        id: `${id}-body`,
        type: 'text',
        text: discussion.trim().slice(0, 140),
        position: { x: cx, y: visualY + (isPortrait ? 130 : 90) },
        style: {
          fontSize: isPortrait ? 34 : 28,
          fontWeight: 600,
          color: text,
          align: 'center',
          maxWidth: Math.round(contentW * 0.9),
        },
        animation: { in: 'fade-in', duration: 20, delay: 14 },
      });
    }
  }

  return {
    id,
    name: cleanTitle,
    duration,
    background,
    subtitle: cleanSubtitle,
    layers,
    transition: { type: bundle.transition, duration: 15, direction: 'left' },
  };
}

export function buildAutoSceneForDocument(params: {
  document: MotionVideoDocument;
  sceneIndex: number;
  title: string;
  discussion: string;
  subtitle?: string;
  visualType: SceneVisualType;
  remotionKind: RemotionVisualKind;
  imageFormat: SceneImageFormat;
  imageSrc?: string;
}): VideoScene {
  const { document: doc, sceneIndex } = params;
  const current = doc.scenes[sceneIndex];
  return buildAutoRemotionScene({
    id: current?.id ?? `scene-${String(sceneIndex + 1).padStart(2, '0')}`,
    index: sceneIndex,
    title: params.title,
    discussion: params.discussion,
    subtitle: params.subtitle || current?.subtitle || params.title,
    duration: current?.duration ?? 5,
    visualType: params.visualType,
    remotionKind: params.remotionKind,
    imageFormat: params.imageFormat,
    imageSrc: params.imageSrc,
    width: doc.config.width,
    height: doc.config.height,
    background: current?.background ?? doc.config.background,
    primary: doc.theme.primary,
    accent: doc.theme.accent,
    text: doc.theme.text,
    animationStyle: doc.config.animationStyle ?? 'tech-dynamic',
  });
}

export function createDefaultLayer(type: VideoLayer['type'], width = 1080, height = 1920): VideoLayer {
  const id = `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  switch (type) {
    case 'text':
      return {
        id,
        type: 'text',
        text: 'Teks Baru',
        position: { x: cx, y: cy },
        style: { fontSize: 54, fontWeight: 800, align: 'center', color: '#F8FAFC', maxWidth: Math.round(width * 0.84) },
        animation: { in: 'mask-rise', duration: 20, delay: 0 },
      };
    case 'shape':
      return {
        id,
        type: 'shape',
        shape: 'rectangle',
        position: { x: cx, y: cy },
        size: { width: 420, height: 180 },
        style: { fill: 'transparent', stroke: '#06B6D4', strokeWidth: 4, borderRadius: 20 },
        animation: { in: 'animated-border', duration: 24, delay: 0 },
      };
    case 'image':
      return {
        id,
        type: 'image',
        mediaType: 'icon',
        iconName: 'sparkles',
        position: { x: cx, y: cy - 120 },
        size: { width: 140, height: 140 },
        style: { color: '#06B6D4', borderRadius: 24 },
        animation: { in: 'pop-bounce', duration: 20, delay: 0 },
      };
    case 'diagram':
      return {
        id,
        type: 'diagram',
        variant: 'process',
        position: { x: cx, y: cy },
        size: { width: Math.round(width * 0.86), height: 260 },
        nodes: [
          { id: 'n1', label: 'Input' },
          { id: 'n2', label: 'Proses', highlight: true },
          { id: 'n3', label: 'Output' },
        ],
        animation: { in: 'spring-up', duration: 24, delay: 4 },
      };
    case 'chart':
      return {
        id,
        type: 'chart',
        variant: 'bar',
        title: 'Metrik Perbandingan',
        position: { x: cx, y: cy + 60 },
        size: { width: Math.round(width * 0.86), height: 380 },
        data: [
          { label: 'Model A', value: 72, suffix: '%' },
          { label: 'Model B', value: 94, suffix: '%' },
        ],
        animation: { in: 'pop-bounce', duration: 28, delay: 6 },
      };
    case 'code':
      return {
        id,
        type: 'code',
        variant: 'editor',
        language: 'ts',
        filename: 'demo.ts',
        typing: true,
        code: 'console.log("Halo Deraly Motion!");',
        position: { x: cx, y: cy },
        size: { width: Math.round(width * 0.86), height: 300 },
        style: { theme: 'dark', fontSize: 24 },
        animation: { in: 'slide-up', duration: 22, delay: 4 },
      };
  }
}
