import {
  BUILTIN_BRAND_BACKGROUNDS,
} from '@/lib/brand/backgrounds';
import {
  DERALY_FALLBACK_LOGO,
  type MotionVideoDocument,
  type VideoAspectRatio,
} from '@/schemas/motion-video';

export interface DeralyBrandColorRow {
  id?: string;
  name?: string;
  hex_code: string;
  role: string;
}

export interface DeralyBrandFontRow {
  id?: string;
  name?: string;
  role: string;
  font_family: string;
}

export interface DeralyBrandKitInput {
  id?: string | null;
  name?: string | null;
  short_name?: string | null;
  tagline?: string | null;
  description?: string | null;
  tone_of_voice?: string[] | null;
  forbidden_words?: string[] | null;
  preferred_cta?: string | null;
  logo_asset_id?: string | null;
  secondary_logo_asset_id?: string | null;
  tagline_logo_asset_id?: string | null;
  hide_right_header_logo?: boolean | null;
  website?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
  facebook?: string | null;
  whatsapp?: string | null;
  default_background_id?: string | null;
  brand_colors?: DeralyBrandColorRow[] | null;
  brand_fonts?: DeralyBrandFontRow[] | null;
}

export interface DeralyOrganizationInput {
  id?: string;
  name?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface VideoBrandOverlay {
  enabled: boolean;
  name: string;
  shortName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  website: string;
  contact: string;
  logoUrl: string;
}

export interface DeralyPalettePreset {
  id: string;
  name: string;
  background: string;
  primary: string;
  accent: string;
  text: string;
}

export const DERALY_PALETTE_PRESETS: DeralyPalettePreset[] = [
  {
    id: 'deraly-indigo',
    name: 'Deraly Indigo',
    background: '#0F172A',
    primary: '#4F46E5',
    accent: '#06B6D4',
    text: '#F8FAFC',
  },
  {
    id: 'deraly-violet',
    name: 'Neural Violet',
    background: '#0E0922',
    primary: '#7C3AED',
    accent: '#22D3EE',
    text: '#F8FAFC',
  },
  {
    id: 'editorial-light',
    name: 'Editorial Light',
    background: '#F5F7FB',
    primary: '#4F46E5',
    accent: '#7C3AED',
    text: '#0B1C30',
  },
  {
    id: 'neubrutalism',
    name: 'Neubrutalism',
    background: '#FFFBEB',
    primary: '#FFEB3B',
    accent: '#FF5252',
    text: '#090A0B',
  },
];

export const VIDEO_FORMAT_PRESETS: Array<{
  ratio: VideoAspectRatio;
  label: string;
  sublabel: string;
  width: number;
  height: number;
}> = [
  { ratio: '9:16', label: '9:16 Reels', sublabel: 'TikTok / Shorts', width: 1080, height: 1920 },
  { ratio: '16:9', label: '16:9 YouTube', sublabel: 'Landscape HD', width: 1920, height: 1080 },
  { ratio: '1:1', label: '1:1 Feed', sublabel: 'Instagram / LI', width: 1080, height: 1080 },
  { ratio: '4:5', label: '4:5 Portrait', sublabel: 'IG Carousel', width: 1080, height: 1350 },
];

export function getDeralyAssetProxyUrl(assetId: string): string {
  return `/api/assets/${assetId}/content`;
}

export function deriveVideoThemeFromBrandKit(brandKit?: DeralyBrandKitInput | null): {
  background: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  font: string;
} {
  const colors = brandKit?.brand_colors ?? [];
  const primary =
    colors.find((c) => c.role.toLowerCase() === 'primary')?.hex_code || '#4F46E5';
  const secondary =
    colors.find((c) => c.role.toLowerCase() === 'secondary')?.hex_code || '#7C3AED';
  const accent =
    colors.find((c) => c.role.toLowerCase() === 'accent')?.hex_code || '#06B6D4';

  const fonts = brandKit?.brand_fonts ?? [];
  const headingFont =
    fonts.find((f) => f.role.toLowerCase() === 'heading')?.font_family ||
    'Plus Jakarta Sans';

  const matchedBg = brandKit?.default_background_id
    ? BUILTIN_BRAND_BACKGROUNDS.find((b) => b.id === brandKit.default_background_id)
    : null;

  const isLightDefault = matchedBg?.textTone === 'dark';
  const background = matchedBg
    ? matchedBg.useBrandRole === 'primary'
      ? primary
      : matchedBg.color
    : '#0F172A';

  return {
    background,
    primary,
    secondary,
    accent,
    text: isLightDefault ? '#0B1C30' : '#F8FAFC',
    font: headingFont,
  };
}

export function mapDeralyBrandToVideoOverlay(params: {
  brandKit?: DeralyBrandKitInput | null;
  organization?: DeralyOrganizationInput | null;
  enabled?: boolean;
  logoOverrideUrl?: string | null;
}): VideoBrandOverlay {
  const { brandKit, organization, enabled = true, logoOverrideUrl } = params;
  const theme = deriveVideoThemeFromBrandKit(brandKit);
  const name = brandKit?.name?.trim() || organization?.name?.trim() || 'Deraly';
  const shortName =
    brandKit?.short_name?.trim() ||
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.slice(0, 12))
      .join(' ') ||
    'Deraly';

  const logoUrl =
    logoOverrideUrl ||
    (brandKit?.logo_asset_id
      ? getDeralyAssetProxyUrl(brandKit.logo_asset_id)
      : DERALY_FALLBACK_LOGO);

  const website =
    brandKit?.website?.trim() || organization?.website?.trim() || '';

  const socialParts = [
    brandKit?.instagram?.trim(),
    brandKit?.whatsapp?.trim(),
  ].filter(Boolean);

  const contact =
    socialParts.length > 0
      ? socialParts.join('  •  ')
      : organization?.email?.trim() || organization?.phone?.trim() || '';

  return {
    enabled,
    name,
    shortName,
    tagline: brandKit?.tagline?.trim() || 'Marketing Communication OS',
    primaryColor: theme.primary,
    secondaryColor: theme.secondary,
    accentColor: theme.accent,
    website,
    contact,
    logoUrl,
  };
}

export function createDeralyDemoDocument(params?: {
  brandKit?: DeralyBrandKitInput | null;
  organization?: DeralyOrganizationInput | null;
  width?: number;
  height?: number;
  title?: string;
}): MotionVideoDocument {
  const theme = deriveVideoThemeFromBrandKit(params?.brandKit);
  const brandName = params?.brandKit?.name?.trim() || params?.organization?.name?.trim() || 'Deraly';
  const cta = params?.brandKit?.preferred_cta?.trim() || 'Mulai Sekarang';
  const width = params?.width ?? 1080;
  const height = params?.height ?? 1920;
  const cx = Math.round(width / 2);
  const isPortrait = height > width;
  const titleY = isPortrait ? 430 : Math.round(height * 0.3);
  const bodyY = isPortrait ? 940 : Math.round(height * 0.62);
  const contentW = Math.round(width * 0.86);

  return {
    version: '1.0',
    meta: {
      title: params?.title?.trim() || `Strategi Konten Konsisten bersama ${brandName}`,
      category: 'marketing',
      description: 'Template demo Motion Video Studio terintegrasi Brand Kit Deraly.',
    },
    config: {
      width,
      height,
      fps: 30,
      background: theme.background,
      animationStyle: 'tech-dynamic',
      subtitleStyle: 'karaoke',
      showBrandOverlay: true,
    },
    theme: {
      font: theme.font,
      primary: theme.primary,
      accent: theme.accent,
      text: theme.text,
    },
    scenes: [
      {
        id: 'scene-01',
        name: 'Masalah Konten yang Tidak Konsisten',
        duration: 5,
        background: theme.background,
        subtitle: 'Sering kehabisan waktu bikin konten yang konsisten dengan identitas brand?',
        layers: [
          {
            id: 's1-icon',
            type: 'image',
            mediaType: 'icon',
            iconName: 'sparkles',
            position: { x: cx, y: isPortrait ? 310 : Math.round(height * 0.16) },
            size: { width: 120, height: 120 },
            style: { color: theme.accent },
            animation: { in: 'pop-bounce', duration: 20, delay: 0 },
          },
          {
            id: 's1-title',
            type: 'text',
            text: 'Konten Konsisten Tanpa Mulai Dari Nol',
            position: { x: cx, y: titleY + (isPortrait ? 130 : 40) },
            style: {
              fontSize: isPortrait ? 66 : 54,
              fontWeight: 800,
              color: theme.text,
              align: 'center',
              maxWidth: contentW,
            },
            animation: { in: 'kinetic-typography', duration: 28, delay: 6 },
          },
          {
            id: 's1-accent',
            type: 'shape',
            shape: 'line',
            position: { x: cx, y: bodyY - (isPortrait ? 100 : 20) },
            size: { width: 280, height: 12 },
            style: { stroke: theme.accent, strokeWidth: 6 },
            animation: { in: 'shape-reveal', duration: 22, delay: 14 },
          },
        ],
        transition: { type: 'slide-push', duration: 15, direction: 'left' },
      },
      {
        id: 'scene-02',
        name: 'Satu Alur Kerja Terintegrasi',
        duration: 5.5,
        background: theme.background,
        subtitle: 'Ubah ide jadi naskah, visual brand, hingga video siap tayang dalam satu ruang kerja.',
        layers: [
          {
            id: 's2-title',
            type: 'text',
            text: 'Satu Alur Produksi Terpadu',
            position: { x: cx, y: titleY - (isPortrait ? 40 : 20) },
            style: {
              fontSize: isPortrait ? 58 : 48,
              fontWeight: 800,
              color: theme.text,
              align: 'center',
              maxWidth: contentW,
            },
            animation: { in: 'mask-rise', duration: 22, delay: 0 },
          },
          {
            id: 's2-diagram',
            type: 'diagram',
            variant: 'process',
            position: { x: cx, y: bodyY },
            size: { width: contentW, height: isPortrait ? 280 : 230 },
            nodes: [
              { id: 'n1', label: 'Ide & Brief', sublabel: 'Campaign' },
              { id: 'n2', label: 'Brand Kit', sublabel: 'Otomatis', highlight: true },
              { id: 'n3', label: 'Motion Video', sublabel: 'Siap Tayang' },
            ],
            animation: { in: 'spring-up', duration: 24, delay: 10 },
          },
        ],
        transition: { type: 'zoom-blur', duration: 15, direction: 'left' },
      },
      {
        id: 'scene-03',
        name: 'Dampak Kecepatan Produksi',
        duration: 5,
        background: theme.background,
        subtitle: 'Tim marketing bisa memproduksi tiga kali lebih cepat dengan kualitas visual yang tetap terjaga.',
        layers: [
          {
            id: 's3-title',
            type: 'text',
            text: 'Efisiensi Produksi Tim',
            position: { x: cx, y: titleY - (isPortrait ? 60 : 30) },
            style: {
              fontSize: isPortrait ? 58 : 48,
              fontWeight: 800,
              color: theme.text,
              align: 'center',
              maxWidth: contentW,
            },
            animation: { in: 'blur-reveal', duration: 20, delay: 0 },
          },
          {
            id: 's3-chart',
            type: 'chart',
            variant: 'bar',
            title: 'Perbandingan Kecepatan Produksi (%)',
            position: { x: cx, y: bodyY + (isPortrait ? 40 : 20) },
            size: { width: contentW, height: isPortrait ? 440 : 340 },
            data: [
              { label: 'Manual', value: 35, suffix: '%', color: '#64748B' },
              { label: 'Template', value: 72, suffix: '%', color: theme.primary },
              { label: `${brandName} Studio`, value: 96, suffix: '%', color: theme.accent },
            ],
            animation: { in: 'pop-bounce', duration: 28, delay: 8 },
          },
        ],
        transition: { type: 'slide-push', duration: 15, direction: 'left' },
      },
      {
        id: 'scene-04',
        name: 'Saatnya Bangun Konten Lebih Cerdas',
        duration: 5,
        background: theme.background,
        subtitle: `Yuk mulai produksi video berkualitas bersama ${brandName} hari ini.`,
        layers: [
          {
            id: 's4-icon',
            type: 'image',
            mediaType: 'icon',
            iconName: 'zap',
            position: { x: cx, y: isPortrait ? 420 : Math.round(height * 0.24) },
            size: { width: 132, height: 132 },
            style: { color: theme.accent },
            animation: { in: 'pop-bounce', duration: 18, delay: 0 },
          },
          {
            id: 's4-title',
            type: 'text',
            text: `Wujudkan Konten Terbaik Bersama ${brandName}`,
            position: { x: cx, y: titleY + (isPortrait ? 260 : 120) },
            style: {
              fontSize: isPortrait ? 60 : 48,
              fontWeight: 800,
              color: theme.text,
              align: 'center',
              maxWidth: contentW,
            },
            animation: { in: 'mask-rise', duration: 22, delay: 6 },
          },
          {
            id: 's4-cta',
            type: 'text',
            text: cta,
            position: { x: cx, y: bodyY + (isPortrait ? 90 : 80) },
            style: {
              fontSize: isPortrait ? 42 : 34,
              fontWeight: 800,
              color: '#FFFFFF',
              backgroundColor: theme.primary,
              padding: 20,
              borderRadius: 999,
              align: 'center',
              maxWidth: Math.round(width * 0.72),
            },
            animation: { in: 'scale-in', duration: 20, delay: 14 },
          },
        ],
        transition: { type: 'fade', duration: 15, direction: 'left' },
      },
    ],
    output: { format: 'mp4', codec: 'h264' },
  };
}
