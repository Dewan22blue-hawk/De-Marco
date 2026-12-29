import type React from "react";
import type { BrandCustomBackground } from "@/schemas/brand";

export type BrandPatternKind = "none" | "grid" | "dots" | "lines" | "corner-frame";

export interface BuiltinBrandBackground {
  id: string;
  name: string;
  kind: "builtin";
  fillType: "solid" | "gradient";
  color: string;
  useBrandRole?: "primary" | "secondary" | "accent";
  gradientFrom?: string;
  gradientTo?: string;
  gradientAngle?: number;
  pattern: BrandPatternKind;
  textTone: "light" | "dark";
}

export type AnyBrandBackground = BuiltinBrandBackground | BrandCustomBackground;

export const BUILTIN_BRAND_BACKGROUNDS: BuiltinBrandBackground[] = [
  {
    id: "brand-primary-solid",
    name: "Brand Primary (Solid)",
    kind: "builtin",
    fillType: "solid",
    color: "#4F46E5",
    useBrandRole: "primary",
    pattern: "none",
    textTone: "light",
  },
  {
    id: "brand-primary-grid",
    name: "Brand Primary + Grid",
    kind: "builtin",
    fillType: "solid",
    color: "#4F46E5",
    useBrandRole: "primary",
    pattern: "grid",
    textTone: "light",
  },
  {
    id: "obsidian-tech",
    name: "Obsidian Dark Tech",
    kind: "builtin",
    fillType: "solid",
    color: "#090A0B",
    pattern: "grid",
    textTone: "light",
  },
  {
    id: "deep-slate-lines",
    name: "Deep Slate Diagonal",
    kind: "builtin",
    fillType: "solid",
    color: "#0F172A",
    pattern: "lines",
    textTone: "light",
  },
  {
    id: "editorial-paper",
    name: "Editorial Light",
    kind: "builtin",
    fillType: "solid",
    color: "#F5F7FB",
    pattern: "dots",
    textTone: "dark",
  },
  {
    id: "pure-white",
    name: "Clean White",
    kind: "builtin",
    fillType: "solid",
    color: "#FFFFFF",
    pattern: "none",
    textTone: "dark",
  },
  {
    id: "grad-primary-secondary",
    name: "Gradasi Primary → Secondary",
    kind: "builtin",
    fillType: "gradient",
    color: "#4F46E5",
    useBrandRole: "primary",
    gradientFrom: "#4F46E5",
    gradientTo: "#7C3AED",
    gradientAngle: 135,
    pattern: "none",
    textTone: "light",
  },
  {
    id: "grad-primary-accent",
    name: "Gradasi Primary → Accent",
    kind: "builtin",
    fillType: "gradient",
    color: "#4F46E5",
    useBrandRole: "primary",
    gradientFrom: "#4F46E5",
    gradientTo: "#06B6D4",
    gradientAngle: 135,
    pattern: "none",
    textTone: "light",
  },
  {
    id: "grad-midnight",
    name: "Midnight Studio",
    kind: "builtin",
    fillType: "gradient",
    color: "#0B1120",
    gradientFrom: "#090D16",
    gradientTo: "#1E1B4B",
    gradientAngle: 150,
    pattern: "corner-frame",
    textTone: "light",
  },
  {
    id: "grad-soft-surface",
    name: "Soft Clay Surface",
    kind: "builtin",
    fillType: "gradient",
    color: "#EEF2FF",
    gradientFrom: "#FFFFFF",
    gradientTo: "#E0E7FF",
    gradientAngle: 180,
    pattern: "none",
    textTone: "dark",
  },
];

export const SUPPORTED_BRAND_FONTS = [
  "Plus Jakarta Sans",
  "Inter",
  "Poppins",
  "Montserrat",
  "Playfair Display",
  "Oswald",
  "Merriweather",
  "Outfit",
  "Raleway",
  "Roboto",
  "Open Sans",
  "Lato",
  "Nunito",
  "Work Sans",
  "Fira Sans",
  "Source Sans 3",
] as const;

export function isHexLight(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace("#", "");
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.58;
}

export function findBrandBackground(
  backgroundId: string | null | undefined,
  customBackgrounds: BrandCustomBackground[] = []
): AnyBrandBackground | null {
  if (!backgroundId) return null;
  const builtin = BUILTIN_BRAND_BACKGROUNDS.find((b) => b.id === backgroundId);
  if (builtin) return builtin;
  return customBackgrounds.find((b) => b.id === backgroundId) ?? null;
}

export function buildPatternOverlayStyle(
  pattern: BrandPatternKind,
  isLightSurface: boolean
): React.CSSProperties | null {
  const line = isLightSurface ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.09)";
  if (pattern === "grid") {
    return {
      backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
      backgroundSize: "36px 36px",
    };
  }
  if (pattern === "dots") {
    return {
      backgroundImage: `radial-gradient(${line} 2px, transparent 2px)`,
      backgroundSize: "28px 28px",
    };
  }
  if (pattern === "lines") {
    return {
      backgroundImage: `repeating-linear-gradient(-45deg, ${line}, ${line} 1px, transparent 1px, transparent 14px)`,
    };
  }
  return null;
}

export function resolveBackgroundAppearance(params: {
  background: AnyBrandBackground | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fallbackColor?: string;
  fallbackTextTone?: "light" | "dark";
}): {
  baseStyle: React.CSSProperties;
  pattern: BrandPatternKind;
  isLightText: boolean;
  uploadedAssetId?: string;
  overlayColor?: string;
  overlayOpacity?: number;
} {
  const {
    background,
    primaryColor,
    secondaryColor,
    accentColor,
    fallbackColor = "#0F172A",
    fallbackTextTone,
  } = params;

  if (!background) {
    const lightSurface = isHexLight(fallbackColor);
    const tone = fallbackTextTone ?? (lightSurface ? "dark" : "light");
    return {
      baseStyle: { backgroundColor: fallbackColor },
      pattern: "none",
      isLightText: tone === "light",
    };
  }

  if (background.kind === "uploaded") {
    const ovColor = background.overlayColor || "#0F172A";
    const ovOpacity = background.overlayOpacity ?? 0.45;
    const tone =
      background.textTone === "auto"
        ? ovOpacity >= 0.35 && !isHexLight(ovColor)
          ? "light"
          : "light"
        : background.textTone;
    return {
      baseStyle: { backgroundColor: ovColor },
      pattern: "none",
      isLightText: tone === "light",
      uploadedAssetId: background.assetId,
      overlayColor: ovColor,
      overlayOpacity: ovOpacity,
    };
  }

  if (background.fillType === "gradient") {
    const from =
      background.id === "grad-primary-secondary" || background.id === "grad-primary-accent"
        ? primaryColor
        : background.gradientFrom || background.color;
    const to =
      background.id === "grad-primary-secondary"
        ? secondaryColor
        : background.id === "grad-primary-accent"
          ? accentColor
          : background.gradientTo || secondaryColor;
    return {
      baseStyle: {
        backgroundColor: from,
        backgroundImage: `linear-gradient(${background.gradientAngle ?? 135}deg, ${from}, ${to})`,
      },
      pattern: background.pattern,
      isLightText: background.textTone === "light",
    };
  }

  const solidHex =
    background.useBrandRole === "primary"
      ? primaryColor
      : background.useBrandRole === "secondary"
        ? secondaryColor
        : background.useBrandRole === "accent"
          ? accentColor
          : background.color;

  const isLightSurface = isHexLight(solidHex);
  return {
    baseStyle: { backgroundColor: solidHex },
    pattern: background.pattern,
    isLightText: background.useBrandRole ? !isLightSurface : background.textTone === "light",
  };
}

export interface ParsedBrandJsonResult {
  ok: boolean;
  errors: string[];
  appliedFields: string[];
  patch?: {
    name?: string;
    short_name?: string;
    tagline?: string;
    description?: string;
    preferred_cta?: string;
    primary_color?: string;
    secondary_color?: string;
    accent_color?: string;
    heading_font?: string;
    body_font?: string;
    tone_of_voice?: string[];
    website?: string;
    instagram?: string;
    whatsapp?: string;
    default_background_id?: string | null;
  };
}

export function generateBrandRebrandPrompt(brief?: string): string {
  const briefText = brief?.trim()
    ? brief.trim()
    : "[TULIS DESKRIPSI BRAND, INDUSTRI, NUANSA WARNA, DAN KONTAK RESMI DI SINI]";

  const sample = {
    name: "Nama Brand atau Organisasi",
    short_name: "BRAND",
    tagline: "Tagline singkat dan berkesan",
    description: "Ringkasan proposisi nilai brand dalam 1-2 kalimat.",
    preferred_cta: "Hubungi Kami Sekarang",
    primary_color: "#4F46E5",
    secondary_color: "#7C3AED",
    accent_color: "#06B6D4",
    heading_font: "Plus Jakarta Sans",
    body_font: "Inter",
    tone_of_voice: ["Profesional", "Modern", "Solutif"],
    website: "deraly.id",
    instagram: "@deraly.id",
    whatsapp: "0812-0000-0000",
    default_background_id: "brand-primary-grid",
  };

  return [
    "Kamu adalah Brand Strategist & Visual Identity Designer.",
    "Buatkan konfigurasi Brand Kit dalam format JSON valid berdasarkan brief berikut:",
    "",
    briefText,
    "",
    "Ketentuan wajib:",
    "1. Warna wajib format HEX 6 digit (#RRGGBB) dengan kontras baca yang kuat.",
    `2. Pilihan font: ${SUPPORTED_BRAND_FONTS.slice(0, 8).join(" | ")}.`,
    `3. Pilihan default_background_id: null | ${BUILTIN_BRAND_BACKGROUNDS.map((b) => b.id).join(" | ")}.`,
    "4. Kembalikan HANYA objek JSON valid tanpa teks tambahan:",
    "",
    "```json",
    JSON.stringify(sample, null, 2),
    "```",
  ].join("\n");
}

function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

function pickField(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in obj && obj[key] !== undefined && obj[key] !== null) return obj[key];
    const found = Object.keys(obj).find((k) => k.toLowerCase() === key.toLowerCase());
    if (found && obj[found] !== undefined && obj[found] !== null) return obj[found];
  }
  return undefined;
}

export function parseBrandRebrandJson(rawJson: string): ParsedBrandJsonResult {
  const cleaned = rawJson
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!cleaned) {
    return { ok: false, errors: ["Input JSON masih kosong."], appliedFields: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      errors: [`Sintaks JSON tidak valid (${err instanceof Error ? err.message : "parse error"}).`],
      appliedFields: [],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, errors: ["JSON harus berupa objek { ... }."], appliedFields: [] };
  }

  const root = parsed as Record<string, unknown>;
  const data =
    root.brand && typeof root.brand === "object" && !Array.isArray(root.brand)
      ? (root.brand as Record<string, unknown>)
      : root;

  const patch: NonNullable<ParsedBrandJsonResult["patch"]> = {};
  const appliedFields: string[] = [];

  const name = pickField(data, ["name", "brandName", "institutionName", "organization"]);
  if (typeof name === "string" && name.trim()) {
    patch.name = name.trim();
    appliedFields.push("Brand Name");
  }

  const shortName = pickField(data, ["short_name", "shortName", "code", "singkatan"]);
  if (typeof shortName === "string" && shortName.trim()) {
    patch.short_name = shortName.trim().slice(0, 12);
    appliedFields.push("Short Name");
  }

  const tagline = pickField(data, ["tagline", "slogan"]);
  if (typeof tagline === "string") {
    patch.tagline = tagline.trim();
    appliedFields.push("Tagline");
  }

  const description = pickField(data, ["description", "deskripsi"]);
  if (typeof description === "string") {
    patch.description = description.trim();
    appliedFields.push("Description");
  }

  const cta = pickField(data, ["preferred_cta", "preferredCta", "cta"]);
  if (typeof cta === "string") {
    patch.preferred_cta = cta.trim();
    appliedFields.push("Preferred CTA");
  }

  const primary = normalizeHex(pickField(data, ["primary_color", "primaryColor", "primary"]));
  if (primary) {
    patch.primary_color = primary;
    appliedFields.push("Primary Color");
  }

  const secondary = normalizeHex(pickField(data, ["secondary_color", "secondaryColor", "secondary"]));
  if (secondary) {
    patch.secondary_color = secondary;
    appliedFields.push("Secondary Color");
  }

  const accent = normalizeHex(pickField(data, ["accent_color", "accentColor", "accent"]));
  if (accent) {
    patch.accent_color = accent;
    appliedFields.push("Accent Color");
  }

  const hFont = pickField(data, ["heading_font", "fontHeading", "headingFont"]);
  if (typeof hFont === "string" && hFont.trim()) {
    const matched = SUPPORTED_BRAND_FONTS.find(
      (f) => f.toLowerCase() === hFont.trim().toLowerCase()
    );
    patch.heading_font = matched ?? "Plus Jakarta Sans";
    appliedFields.push("Heading Font");
  }

  const bFont = pickField(data, ["body_font", "fontBody", "bodyFont"]);
  if (typeof bFont === "string" && bFont.trim()) {
    const matched = SUPPORTED_BRAND_FONTS.find(
      (f) => f.toLowerCase() === bFont.trim().toLowerCase()
    );
    patch.body_font = matched ?? "Inter";
    appliedFields.push("Body Font");
  }

  const tone = pickField(data, ["tone_of_voice", "toneOfVoice", "tone"]);
  if (Array.isArray(tone)) {
    const cleanedTone = tone.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
    if (cleanedTone.length > 0) {
      patch.tone_of_voice = cleanedTone;
      appliedFields.push("Tone of Voice");
    }
  }

  const website = pickField(data, ["website", "web", "url"]);
  if (typeof website === "string") {
    patch.website = website.trim().replace(/^https?:\/\//i, "");
    appliedFields.push("Website");
  }

  const instagram = pickField(data, ["instagram", "ig", "socialHandle"]);
  if (typeof instagram === "string") {
    patch.instagram = instagram.trim();
    appliedFields.push("Instagram");
  }

  const whatsapp = pickField(data, ["whatsapp", "wa", "phone"]);
  if (typeof whatsapp === "string") {
    patch.whatsapp = whatsapp.trim();
    appliedFields.push("WhatsApp");
  }

  const bgId = pickField(data, ["default_background_id", "defaultBackgroundId"]);
  if (bgId === null || bgId === "null" || bgId === "") {
    patch.default_background_id = null;
    appliedFields.push("Default Background");
  } else if (typeof bgId === "string") {
    const valid = BUILTIN_BRAND_BACKGROUNDS.some((b) => b.id === bgId.trim());
    if (valid) {
      patch.default_background_id = bgId.trim();
      appliedFields.push("Default Background");
    }
  }

  if (appliedFields.length === 0) {
    return {
      ok: false,
      errors: ["Tidak ada field Brand yang dikenali pada objek JSON tersebut."],
      appliedFields: [],
    };
  }

  return { ok: true, errors: [], appliedFields, patch };
}
