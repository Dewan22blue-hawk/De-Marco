# PRD — DERALY MOTION VIDEO STUDIO (Remotion Content Generator)

**Versi:** 1.0 — Execution Ready  
**Produk:** Deraly Marketing Communication & Business Development Platform (`PT Deraly Innovation Digital`)  
**Sumber Referensi Fitur:** `carousel-maker` (`src/modules/video-generator/`)  
**Standar Arsitektur:** `AGENTS.md` v1.0 (P0 Security/RLS, P1 Reuse-First, P2 Quality, P3 Claymorphism UI)

---

## 1. Executive Summary

Modul **Motion Studio** menambahkan kemampuan produksi konten video motion graphics programatik (Reels, TikTok, Shorts, YouTube Explainer, Social Feed) ke dalam platform Deraly tanpa infrastruktur rendering server tambahan pada Fase 1.

Seluruh konfigurasi identitas brand, logo, warna, font, gambar, audio (BGM/voiceover), dan hasil video **terintegrasi penuh** dengan aset existing Deraly (**Brand Kit**, **Asset Library Supabase**, **AI Engine Gemini + `ai_runs`**, **Campaigns**, dan **Content Library**).

## 2. Arsitektur & Transformasi Utama

| Aspek | Sumber (`carousel-maker`) | Deraly (Target) |
| --- | --- | --- |
| Framework | Vite + React 18 | Next.js 16 App Router + React 19 + TypeScript Strict |
| Multi-tenant Persistence | IndexedDB / localStorage | PostgreSQL Supabase (`video_projects`, `video_project_versions`) + RLS |
| Asset Storage | `public/video-assets/` & IndexedDB | Supabase Storage bucket `assets` via `deraly-asset:<uuid>` + proxy `/api/assets/[id]/content` |
| Brand Identity | Hardcoded presets (`UBSI`, `CumanGitu`, `Joyo`) | Dinamis dari Brand Kit Deraly (`brands`, `brand_colors`, `brand_fonts`, fallback `/logo-deraly.png`) |
| AI Generation | Manual copy-paste prompt eksternal | **Dual-Mode**: Native Gemini (`runAITask` + `ai_runs`) + Manual Prompt/JSON fallback |
| UI Primitives | Custom primitives + `alert()` | Reuse `@/components/ui/*` + `AlertModal` + Modern Claymorphism |
| Rendering Fase 1 | Browser Render (`html-to-image` + `MediaRecorder`) | Browser Render + **Simpan Hasil ke Asset Library Deraly** |

## 3. Ruang Lingkup & Roadmap

### Fase 1 (Implementasi Saat Ini)
- **Motion Studio Library** (`/dashboard/videos`) — daftar proyek video RLS-scoped, search, filter, duplikasi, arsip, hapus.
- **2-Stage Video Setup Wizard** (`/dashboard/videos/new`) — konfigurasi rasio (`9:16`, `16:9`, `1:1`, `4:5`), 5 gaya animasi, subtitle (`karaoke`/`classic`/`off`), Brand Kit Deraly sync, AI Outline generator (Gemini / manual prompt), Voiceover guide, dan pemilihan audio.
- **3-Panel Motion Studio Workspace** (`/dashboard/videos/[id]`) — Scene builder & layer tree, live Remotion `<Player>` preview (auto-fit, click-to-play, fullscreen `ESC`), 3-tab Inspector, autosave/versioning, dan Browser Render + Save to Asset Library.
- **Cross-Module Hand-off** — tombol *Create Motion Video* di Content Library (`AutoGenerateForm`).

### Fase 2 (Future Roadmap)
- Multi-Slide Instagram Carousel Studio (adopsi editor slide PNG/ZIP dari `carousel-maker`).
- Server-side Native MP4 H.264 rendering via **Remotion Lambda (AWS)** atau **Vercel Sandbox**.
- Penjadwalan otomatis hasil video ke Content Calendar & N8N Auto Post.

## 4. Functional Requirements

- **FR-01:** Multi-tenant video project CRUD dengan permission RBAC `videos.read`, `videos.create`, `videos.update`, `videos.delete`.
- **FR-02:** Zod strict validation (`MotionVideoDocument` v1.0) dengan referensi aset aman `deraly-asset:<uuid>` atau `/logo-deraly.png`.
- **FR-03:** Anti-IDOR verification di server untuk seluruh `asset_id`, `campaign_id`, dan `content_id`.
- **FR-04:** 6 layer visual Remotion (`text`, `shape`, `image/icon/video`, `diagram`, `chart`, `code`), 5 gaya animasi, 20 preset animasi, 7 transisi, dan Karaoke subtitle Reels/TikTok safe-zone.
- **FR-05:** Proxy asset same-origin `GET /api/assets/[id]/content` terautentikasi & RLS-scoped agar browser rendering bebas CORS tainting.
- **FR-06:** Dual-Mode AI Outline & Scene Generation terintegrasi dengan `runAITask` + `ai_runs` observability.
- **FR-07:** Browser Render (`540p`, `720p`, `1080p`) dengan Web Audio API mixing (BGM + Voiceover) dan 1-klik *Simpan ke Asset Library*.

## 5. Non-Functional & Compliance Requirements

- Server Components default; Client Components & `@remotion/player` dimuat via `next/dynamic` (`ssr: false`).
- Zero native `alert()`, `confirm()`, atau `prompt()`; seluruh notifikasi/konfirmasi menggunakan `AlertModal`.
- Lolos `npm run typecheck`, `npm run lint`, dan `npm run build`.
- Aksesibilitas WCAG 2.1 AA: click-to-play default, focus-visible rings, aria-labels, responsive `375px`–`1440px`.
