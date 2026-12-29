import type { TemplateElement, TemplateVariable } from "@/schemas/template";

export type GalleryVisualVariant =
  | "brand-card"
  | "dark-technical"
  | "editorial-clean"
  | "bold-poster";

export type GalleryLayoutKind =
  | "cover"
  | "steps-list"
  | "promo-hero"
  | "quote-stat"
  | "profile-spotlight"
  | "event-schedule";

export interface GalleryTemplateBlueprint {
  id: string;
  code: string;
  name: string;
  category: string;
  categorySlug: string;
  templateType: "social_post" | "poster" | "flyer" | "banner";
  version: string;
  description: string;
  aspectRatioLabel: string;
  width: number;
  height: number;
  slideCount: number;
  visualVariant: GalleryVisualVariant;
  layoutKind: GalleryLayoutKind;
  recommendedBackgroundId: string;
  previewContent: {
    badge: string;
    headline: string;
    subtitle: string;
    bullets?: string[];
    statValue?: string;
    statLabel?: string;
    cta: string;
  };
}

export const GALLERY_BLUEPRINTS: GalleryTemplateBlueprint[] = [
  {
    id: "dark-technical-ai",
    code: "gallery-dark-technical-ai",
    name: "Dark Technical & AI",
    category: "Teknologi & AI",
    categorySlug: "technology",
    templateType: "social_post",
    version: "1.0",
    description:
      "Kanvas gelap beraksen grid presisi untuk edukasi AI, arsitektur produk, dan bedah fitur teknis.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 5,
    visualVariant: "dark-technical",
    layoutKind: "steps-list",
    recommendedBackgroundId: "obsidian-tech",
    previewContent: {
      badge: "AI WORKFLOW",
      headline: "Arsitektur Otomasi Konten Modern",
      subtitle: "Tiga lapisan utama agar produksi visual tetap akurat dan konsisten.",
      bullets: [
        "Sinkronisasi aturan Brand Kit terpusat",
        "Kompilasi layout deterministik bebas distorsi",
        "Distribusi multi-format dalam satu klik",
      ],
      cta: "Geser untuk bedah arsitektur",
    },
  },
  {
    id: "tips-education-carousel",
    code: "gallery-tips-education",
    name: "Tips & Edukasi Praktis",
    category: "Edukasi",
    categorySlug: "education",
    templateType: "social_post",
    version: "1.0",
    description:
      "Susunan poin bernomor yang jernih untuk merangkum panduan langkah demi langkah dan tips industri.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 6,
    visualVariant: "editorial-clean",
    layoutKind: "steps-list",
    recommendedBackgroundId: "editorial-paper",
    previewContent: {
      badge: "PANDUAN PRAKTIS",
      headline: "5 Kebiasaan Tim Marketing Berkinerja Tinggi",
      subtitle: "Bangun ritme publikasi mingguan tanpa mengorbankan kualitas visual.",
      bullets: [
        "Gunakan blueprint desain yang tervalidasi",
        "Kunci elemen identitas & kanal kontak resmi",
        "Jadwalkan evaluasi metrik setiap akhir pekan",
      ],
      cta: "Simpan panduan ini",
    },
  },
  {
    id: "campaign-promo-hero",
    code: "gallery-campaign-promo",
    name: "Promosi Layanan & Campaign",
    category: "Promosi",
    categorySlug: "promotion",
    templateType: "flyer",
    version: "1.0",
    description:
      "Visual penawaran bernuansa berani dengan fokus pada nilai manfaat utama dan tombol ajakan bertindak.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 5,
    visualVariant: "bold-poster",
    layoutKind: "promo-hero",
    recommendedBackgroundId: "grad-primary-secondary",
    previewContent: {
      badge: "PENAWARAN KHUSUS",
      headline: "Transformasi Digital Bisnis Anda Lebih Cepat",
      subtitle: "Solusi terintegrasi dari strategi brand, produksi konten, hingga eksekusi kampanye.",
      statValue: "3x",
      statLabel: "Lebih cepat dari alur desain konvensional",
      cta: "Konsultasi Gratis Hari Ini",
    },
  },
  {
    id: "official-announcement",
    code: "gallery-official-announcement",
    name: "Pengumuman & Rilis Resmi",
    category: "Korporat",
    categorySlug: "announcement",
    templateType: "poster",
    version: "1.0",
    description:
      "Tata letak formal dan berwibawa untuk pemberitahuan perusahaan, pembaruan kebijakan, atau rilis publik.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 3,
    visualVariant: "brand-card",
    layoutKind: "cover",
    recommendedBackgroundId: "brand-primary-grid",
    previewContent: {
      badge: "INFORMASI RESMI",
      headline: "Peluncuran Standar Identitas Visual Terbaru",
      subtitle: "Seluruh kanal komunikasi resmi kini menggunakan sistem desain terpadu untuk menjaga konsistensi layanan.",
      cta: "Baca informasi selengkapnya",
    },
  },
  {
    id: "event-workshop-invite",
    code: "gallery-event-workshop",
    name: "Event, Webinar & Workshop",
    category: "Event",
    categorySlug: "event",
    templateType: "poster",
    version: "1.0",
    description:
      "Poster undangan acara lengkap dengan blok tanggal, waktu, lokasi/platform, dan agenda utama.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 4,
    visualVariant: "brand-card",
    layoutKind: "event-schedule",
    recommendedBackgroundId: "grad-midnight",
    previewContent: {
      badge: "LIVE WORKSHOP",
      headline: "Strategi Konten Berbasis Data & AI 2027",
      subtitle: "Kamis, 14 Januari • 14.00 WIB • Zoom Webinar Eksklusif",
      bullets: [
        "Sesi 1: Audit Brand & Pesan Utama",
        "Sesi 2: Produksi Cepat Carousel & Motion Video",
      ],
      cta: "Amankan Kursi Sekarang",
    },
  },
  {
    id: "product-service-intro",
    code: "gallery-service-intro",
    name: "Katalog Produk & Layanan",
    category: "Produk",
    categorySlug: "product",
    templateType: "social_post",
    version: "1.0",
    description:
      "Memperkenalkan keunggulan produk atau paket layanan secara terstruktur agar mudah dibandingkan calon klien.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 5,
    visualVariant: "editorial-clean",
    layoutKind: "steps-list",
    recommendedBackgroundId: "grad-soft-surface",
    previewContent: {
      badge: "SOLUSI UNGGULAN",
      headline: "Paket Manajemen Konten & Kreatif Terpadu",
      subtitle: "Dirancang untuk tim yang mengutamakan kecepatan eksekusi dan kerapian brand.",
      bullets: [
        "Perencanaan kalender editorial bulanan",
        "Desain visual feed, story, dan video pendek",
        "Laporan performa & rekomendasi optimasi",
      ],
      cta: "Pelajari Paket Layanan",
    },
  },
  {
    id: "client-success-story",
    code: "gallery-client-story",
    name: "Studi Kasus & Testimoni Klien",
    category: "Studi Kasus",
    categorySlug: "corporate",
    templateType: "social_post",
    version: "1.0",
    description:
      "Menampilkan kutipan testimoni dan dampak terukur dari kolaborasi bersama mitra atau pelanggan.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 5,
    visualVariant: "brand-card",
    layoutKind: "quote-stat",
    recommendedBackgroundId: "deep-slate-lines",
    previewContent: {
      badge: "STUDI KASUS",
      headline: "“Waktu produksi kampanye kami terpangkas lebih dari separuh.”",
      subtitle: "Kolaborasi transformasi workflow kreatif bersama tim pemasaran regional.",
      statValue: "+140%",
      statLabel: "Peningkatan konsistensi publikasi mingguan",
      cta: "Lihat Studi Kasus Lengkap",
    },
  },
  {
    id: "metric-milestone-highlight",
    code: "gallery-metric-highlight",
    name: "Sorotan Data & Pencapaian",
    category: "Korporat",
    categorySlug: "corporate",
    templateType: "social_post",
    version: "1.0",
    description:
      "Menonjolkan angka pencapaian, laporan tahunan, atau metrik performa kunci dengan tipografi kontras tinggi.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 4,
    visualVariant: "bold-poster",
    layoutKind: "quote-stat",
    recommendedBackgroundId: "grad-primary-accent",
    previewContent: {
      badge: "SOROTAN KINERJA",
      headline: "Pertumbuhan Jangkauan Organik Kuartal Ini",
      subtitle: "Didorong oleh format edukasi visual dan video pendek vertikal yang konsisten.",
      statValue: "96%",
      statLabel: "Tingkat kepatuhan standar identitas brand",
      cta: "Unduh Ringkasan Laporan",
    },
  },
  {
    id: "leader-speaker-profile",
    code: "gallery-speaker-profile",
    name: "Profil Tim & Pembicara",
    category: "Event",
    categorySlug: "event",
    templateType: "social_post",
    version: "1.0",
    description:
      "Memperkenalkan narasumber, pimpinan divisi, atau talenta ahli dengan ruang foto potret yang bersih.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 4,
    visualVariant: "editorial-clean",
    layoutKind: "profile-spotlight",
    recommendedBackgroundId: "pure-white",
    previewContent: {
      badge: "PROFIL AHLI",
      headline: "Mengenal Tim Arsitek Strategi Kreatif Kami",
      subtitle: "Berpengalaman mendampingi puluhan organisasi membangun sistem komunikasi modern.",
      cta: "Kenali Tim Lebih Dekat",
    },
  },
  {
    id: "career-hiring-opportunity",
    code: "gallery-career-hiring",
    name: "Rekrutmen & Peluang Karier",
    category: "Korporat",
    categorySlug: "announcement",
    templateType: "flyer",
    version: "1.0",
    description:
      "Pengumuman lowongan kerja dan budaya tim dengan kualifikasi posisi yang jelas serta instruksi lamaran.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 4,
    visualVariant: "brand-card",
    layoutKind: "steps-list",
    recommendedBackgroundId: "brand-primary-solid",
    previewContent: {
      badge: "KAMI MEREKRUT",
      headline: "Bergabung Membangun Masa Depan Komunikasi Digital",
      subtitle: "Posisi terbuka untuk talenta kreatif, produk, dan strategi pemasaran.",
      bullets: [
        "Product Designer (UI/UX Sistem Desain)",
        "Content & Motion Specialist",
        "Business Development Executive",
      ],
      cta: "Kirim Portofolio Terbaik Anda",
    },
  },
  {
    id: "project-portfolio-showcase",
    code: "gallery-portfolio-showcase",
    name: "Showcase Proyek & Inovasi",
    category: "Teknologi & AI",
    categorySlug: "technology",
    templateType: "social_post",
    version: "1.0",
    description:
      "Menampilkan karya terbaru, rilis fitur aplikasi, atau purwarupa inovasi dengan struktur masalah-solusi.",
    aspectRatioLabel: "4:5 Portrait",
    width: 1080,
    height: 1350,
    slideCount: 5,
    visualVariant: "dark-technical",
    layoutKind: "promo-hero",
    recommendedBackgroundId: "obsidian-tech",
    previewContent: {
      badge: "RILIS FITUR",
      headline: "Motion Video Studio Kini Hadir di Workspace Anda",
      subtitle: "Ubah naskah singkat menjadi video animasi siap unggah langsung dari browser.",
      statValue: "60fps",
      statLabel: "Pratinjau interaktif tersinkronisasi penuh",
      cta: "Coba Fitur Sekarang",
    },
  },
  {
    id: "square-quick-insight",
    code: "gallery-square-insight",
    name: "Square Feed Insight 1:1",
    category: "Edukasi",
    categorySlug: "education",
    templateType: "social_post",
    version: "1.0",
    description:
      "Format persegi serbaguna untuk LinkedIn, Instagram, dan WhatsApp Business dengan pesan ringkas padat.",
    aspectRatioLabel: "1:1 Square",
    width: 1080,
    height: 1080,
    slideCount: 4,
    visualVariant: "brand-card",
    layoutKind: "cover",
    recommendedBackgroundId: "grad-primary-secondary",
    previewContent: {
      badge: "INSIGHT HARIAN",
      headline: "Kejelasan Pesan Selalu Mengalahkan Kerumitan Visual",
      subtitle: "Fokuskan setiap halaman pada satu gagasan utama agar audiens langsung menangkap nilai Anda.",
      cta: "Bagikan ke Tim Anda",
    },
  },
];

export function getGalleryCategories(): string[] {
  return Array.from(new Set(GALLERY_BLUEPRINTS.map((b) => b.category)));
}

export function getGalleryBlueprintById(id: string): GalleryTemplateBlueprint | undefined {
  return GALLERY_BLUEPRINTS.find((b) => b.id === id);
}

export function buildTemplateElementsFromBlueprint(params: {
  blueprint: GalleryTemplateBlueprint;
  brandName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  logoAssetId?: string | null;
  footerText: string;
}): {
  backgroundHex: string;
  variables: Omit<TemplateVariable, "id">[];
  elements: Omit<TemplateElement, "id">[];
} {
  const {
    blueprint,
    brandName,
    tagline,
    primaryColor,
    accentColor,
    headingFont,
    bodyFont,
    logoAssetId,
    footerText,
  } = params;

  const isLight =
    blueprint.visualVariant === "editorial-clean" ||
    blueprint.recommendedBackgroundId === "pure-white" ||
    blueprint.recommendedBackgroundId === "editorial-paper" ||
    blueprint.recommendedBackgroundId === "grad-soft-surface";

  const backgroundHex =
    blueprint.visualVariant === "dark-technical"
      ? "#090A0B"
      : isLight
        ? "#F5F7FB"
        : primaryColor;

  const textHex = isLight ? "#0B1C30" : "#F8FAFC";
  const mutedHex = isLight ? "#475569" : "#CBD5E1";
  const h = blueprint.height;
  const w = blueprint.width;

  const variables: Omit<TemplateVariable, "id">[] = [
    {
      variable_key: "badge",
      label: "Label / Badge",
      variable_type: "text",
      default_value: blueprint.previewContent.badge,
      placeholder: "Masukkan kategori singkat",
      is_required: false,
      max_length: 40,
      sort_order: 0,
      validation_rules: {},
    },
    {
      variable_key: "headline",
      label: "Judul Utama",
      variable_type: "text",
      default_value: blueprint.previewContent.headline,
      placeholder: "Masukkan judul utama",
      is_required: true,
      max_length: 90,
      sort_order: 1,
      validation_rules: {},
    },
    {
      variable_key: "subtitle",
      label: "Subjudul / Penjelasan",
      variable_type: "long_text",
      default_value: blueprint.previewContent.subtitle,
      placeholder: "Masukkan penjelasan pendukung",
      is_required: false,
      max_length: 220,
      sort_order: 2,
      validation_rules: {},
    },
    {
      variable_key: "cta",
      label: "Call to Action",
      variable_type: "text",
      default_value: blueprint.previewContent.cta,
      placeholder: "Teks ajakan bertindak",
      is_required: false,
      max_length: 50,
      sort_order: 3,
      validation_rules: {},
    },
  ];

  const elements: Omit<TemplateElement, "id">[] = [];

  if (logoAssetId) {
    elements.push({
      element_type: "logo",
      role: "brand_logo",
      asset_id: logoAssetId,
      x: 72,
      y: 64,
      width: 76,
      height: 76,
      rotation: 0,
      opacity: 1,
      z_index: 10,
      visible: true,
      locked: true,
      content: brandName,
      style: { objectFit: "contain" },
      metadata: { lockedByBrand: true },
    });
  }

  elements.push(
    {
      element_type: "text",
      role: "brand_header",
      x: logoAssetId ? 164 : 72,
      y: 72,
      width: 640,
      height: 60,
      rotation: 0,
      opacity: 1,
      z_index: 11,
      visible: true,
      locked: true,
      content: tagline ? `${brandName} — ${tagline}` : brandName,
      style: {
        fontFamily: bodyFont,
        fontSize: 24,
        fontWeight: 700,
        color: textHex,
      },
      metadata: { lockedByBrand: true },
    },
    {
      element_type: "badge",
      role: "badge",
      x: 72,
      y: 230,
      width: 340,
      height: 54,
      rotation: 0,
      opacity: 1,
      z_index: 12,
      visible: true,
      locked: false,
      content: blueprint.previewContent.badge,
      style: {
        fontFamily: headingFont,
        fontSize: 22,
        fontWeight: 800,
        color: "#FFFFFF",
        backgroundColor: accentColor,
        borderRadius: 999,
        paddingX: 24,
        paddingY: 12,
      },
      metadata: { variableKey: "badge" },
    },
    {
      element_type: "text",
      role: "headline",
      x: 72,
      y: 320,
      width: w - 144,
      height: 240,
      rotation: 0,
      opacity: 1,
      z_index: 13,
      visible: true,
      locked: false,
      content: blueprint.previewContent.headline,
      style: {
        fontFamily: headingFont,
        fontSize: 64,
        fontWeight: 800,
        lineHeight: 1.18,
        color: textHex,
      },
      metadata: { variableKey: "headline" },
    },
    {
      element_type: "text",
      role: "subtitle",
      x: 72,
      y: 590,
      width: w - 144,
      height: 180,
      rotation: 0,
      opacity: 1,
      z_index: 14,
      visible: true,
      locked: false,
      content: blueprint.previewContent.bullets?.length
        ? `${blueprint.previewContent.subtitle}\n\n${blueprint.previewContent.bullets.map((b, i) => `${i + 1}. ${b}`).join("\n")}`
        : blueprint.previewContent.subtitle,
      style: {
        fontFamily: bodyFont,
        fontSize: 30,
        fontWeight: 500,
        lineHeight: 1.45,
        color: mutedHex,
      },
      metadata: { variableKey: "subtitle" },
    },
    {
      element_type: "button",
      role: "cta",
      x: 72,
      y: h - 240,
      width: 460,
      height: 82,
      rotation: 0,
      opacity: 1,
      z_index: 15,
      visible: true,
      locked: false,
      content: blueprint.previewContent.cta,
      style: {
        fontFamily: headingFont,
        fontSize: 26,
        fontWeight: 800,
        color: "#FFFFFF",
        backgroundColor: isLight ? primaryColor : accentColor,
        borderRadius: 24,
        textAlign: "center",
      },
      metadata: { variableKey: "cta" },
    },
    {
      element_type: "text",
      role: "brand_footer",
      x: 72,
      y: h - 96,
      width: w - 144,
      height: 44,
      rotation: 0,
      opacity: 0.82,
      z_index: 16,
      visible: true,
      locked: true,
      content: footerText,
      style: {
        fontFamily: bodyFont,
        fontSize: 22,
        fontWeight: 600,
        color: mutedHex,
      },
      metadata: { lockedByBrand: true },
    }
  );

  return { backgroundHex, variables, elements };
}
