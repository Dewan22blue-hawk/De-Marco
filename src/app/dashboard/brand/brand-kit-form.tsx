/* eslint-disable @next/next/no-img-element */
"use client"

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileJson,
  Film,
  Globe,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import {
  createBrandProfile,
  deleteBrandProfile,
  generateBrandRebrandAction,
  switchActiveBrand,
  upsertBrandKit,
} from "./actions"
import {
  BrandSlidePreview,
  type BrandPreviewIdentity,
} from "@/components/features/brand/BrandSlidePreview"
import { BrandVideoPreviewLoader } from "@/components/features/brand/BrandVideoPreviewLoader"
import {
  AssetPickerModal,
  type Asset,
} from "@/components/dashboard/assets/asset-picker-modal"
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from "@/components/ui/alert-modal"
import { Button } from "@/components/ui/button"
import { CustomSelect } from "@/components/ui/custom-select"
import { FontPicker } from "@/components/ui/font-picker"
import { Input } from "@/components/ui/input"
import { TagsInput } from "@/components/ui/tags-input"
import { Textarea } from "@/components/ui/textarea"
import {
  BUILTIN_BRAND_BACKGROUNDS,
  SUPPORTED_BRAND_FONTS,
  findBrandBackground,
  generateBrandRebrandPrompt,
  parseBrandRebrandJson,
} from "@/lib/brand/backgrounds"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import type { BrandCustomBackground } from "@/schemas/brand"

type AssetSlotTarget =
  | "primary-logo"
  | "secondary-logo"
  | "tagline-logo"
  | "custom-background"

interface LinkedAssetSummary {
  id: string
  name: string
  storage_path: string
  storage_bucket: string
}

export function BrandKitForm({
  initialData,
  brandProfiles = [],
  organization,
  organizationId,
}: {
  initialData: any
  brandProfiles?: any[]
  organization?: { name?: string | null; website?: string | null; phone?: string | null } | null
  organizationId: string
}) {
  const router = useRouter()
  const supabase = createClient()
  const [isPending, startTransition] = useTransition()

  const [name, setName] = useState<string>(
    initialData?.name || organization?.name || "Deraly"
  )
  const [shortName, setShortName] = useState<string>(
    initialData?.short_name || ""
  )
  const [tagline, setTagline] = useState<string>(initialData?.tagline || "")
  const [description, setDescription] = useState<string>(
    initialData?.description || ""
  )
  const [preferredCta, setPreferredCta] = useState<string>(
    initialData?.preferred_cta || ""
  )

  const [website, setWebsite] = useState<string>(
    initialData?.website ?? organization?.website ?? ""
  )
  const [instagram, setInstagram] = useState<string>(
    initialData?.instagram || ""
  )
  const [tiktok, setTiktok] = useState<string>(initialData?.tiktok || "")
  const [facebook, setFacebook] = useState<string>(initialData?.facebook || "")
  const [whatsapp, setWhatsapp] = useState<string>(
    initialData?.whatsapp ?? organization?.phone ?? ""
  )

  const [toneOfVoice, setToneOfVoice] = useState<string[]>(
    initialData?.tone_of_voice || []
  )
  const [forbiddenWords, setForbiddenWords] = useState<string[]>(
    initialData?.forbidden_words || []
  )

  const toLinkedAsset = (raw: Record<string, unknown> | null | undefined, fallbackId?: string | null): LinkedAssetSummary | null => {
    if (!raw || (!raw.id && !fallbackId)) return null
    return {
      id: String(raw.id || fallbackId),
      name: String(raw.name || "Logo Brand"),
      storage_path: String(raw.storage_path || ""),
      storage_bucket: String(raw.storage_bucket || "assets"),
    }
  }

  const [logoAsset, setLogoAsset] = useState<LinkedAssetSummary | null>(() =>
    toLinkedAsset(initialData?.logo, initialData?.logo_asset_id)
  )
  const [secondaryLogoAsset, setSecondaryLogoAsset] =
    useState<LinkedAssetSummary | null>(() =>
      toLinkedAsset(
        initialData?.secondary_logo,
        initialData?.secondary_logo_asset_id
      )
    )
  const [taglineLogoAsset, setTaglineLogoAsset] =
    useState<LinkedAssetSummary | null>(() =>
      toLinkedAsset(initialData?.tagline_logo, initialData?.tagline_logo_asset_id)
    )
  const [hideRightHeaderLogo, setHideRightHeaderLogo] = useState<boolean>(
    Boolean(initialData?.hide_right_header_logo)
  )

  const defaultColors = [
    { id: "new_1", name: "Primary", hex_code: "#4F46E5", role: "primary" },
    { id: "new_2", name: "Secondary", hex_code: "#7C3AED", role: "secondary" },
    { id: "new_3", name: "Accent", hex_code: "#06B6D4", role: "accent" },
  ]
  const [colors, setColors] = useState<Record<string, string>[]>(
    initialData?.brand_colors?.length > 0
      ? initialData.brand_colors
      : defaultColors
  )
  const [copiedColor, setCopiedColor] = useState<string | null>(null)

  const [headingFont, setHeadingFont] = useState<string>(
    initialData?.brand_fonts?.find(
      (f: Record<string, string>) => f.role === "heading"
    )?.font_family || "Plus Jakarta Sans"
  )
  const [bodyFont, setBodyFont] = useState<string>(
    initialData?.brand_fonts?.find(
      (f: Record<string, string>) => f.role === "body"
    )?.font_family || "Inter"
  )

  const [defaultBackgroundId, setDefaultBackgroundId] = useState<string | null>(
    initialData?.default_background_id || null
  )
  const [customBackgrounds, setCustomBackgrounds] = useState<
    BrandCustomBackground[]
  >(() =>
    Array.isArray(initialData?.custom_backgrounds)
      ? initialData.custom_backgrounds
      : []
  )

  const [rebrandBrief, setRebrandBrief] = useState("")
  const [isGeneratingAi, setIsGeneratingAi] = useState(false)
  const [showManualJson, setShowManualJson] = useState(false)
  const [manualJsonInput, setManualJsonInput] = useState("")
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  const [isNewProfileOpen, setIsNewProfileOpen] = useState(false)
  const [newProfileName, setNewProfileName] = useState("")
  const [newProfileTagline, setNewProfileTagline] = useState("")
  const [pendingDeleteProfile, setPendingDeleteProfile] = useState<{
    id: string
    name: string
  } | null>(null)

  const [pickerSlot, setPickerSlot] = useState<AssetSlotTarget | null>(null)
  const [previewTab, setPreviewTab] = useState<"slide" | "video">("slide")
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [noticeModal, setNoticeModal] = useState<{
    title: string
    description: string
  } | null>(null)

  const getPublicUrl = (bucket: string, path: string) =>
    supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl

  const primaryHex =
    colors.find((c) => c.role?.toLowerCase() === "primary")?.hex_code ||
    colors[0]?.hex_code ||
    "#4F46E5"
  const secondaryHex =
    colors.find((c) => c.role?.toLowerCase() === "secondary")?.hex_code ||
    colors[1]?.hex_code ||
    "#7C3AED"
  const accentHex =
    colors.find((c) => c.role?.toLowerCase() === "accent")?.hex_code ||
    colors[2]?.hex_code ||
    "#06B6D4"

  const previewIdentity: BrandPreviewIdentity = useMemo(
    () => ({
      name,
      shortName,
      tagline,
      preferredCta,
      logoUrl: logoAsset
        ? getPublicUrl(logoAsset.storage_bucket, logoAsset.storage_path)
        : "/logo-deraly.png",
      secondaryLogoUrl: secondaryLogoAsset
        ? getPublicUrl(
            secondaryLogoAsset.storage_bucket,
            secondaryLogoAsset.storage_path
          )
        : null,
      taglineLogoUrl: taglineLogoAsset
        ? getPublicUrl(
            taglineLogoAsset.storage_bucket,
            taglineLogoAsset.storage_path
          )
        : null,
      hideRightHeaderLogo,
      primaryColor: primaryHex,
      secondaryColor: secondaryHex,
      accentColor: accentHex,
      headingFont,
      bodyFont,
      website,
      instagram,
      tiktok,
      whatsapp,
      defaultBackgroundId,
      customBackgrounds,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      name,
      shortName,
      tagline,
      preferredCta,
      logoAsset,
      secondaryLogoAsset,
      taglineLogoAsset,
      hideRightHeaderLogo,
      primaryHex,
      secondaryHex,
      accentHex,
      headingFont,
      bodyFont,
      website,
      instagram,
      tiktok,
      whatsapp,
      defaultBackgroundId,
      customBackgrounds,
    ]
  )

  const selectedBgItem = useMemo(
    () => findBrandBackground(defaultBackgroundId, customBackgrounds),
    [defaultBackgroundId, customBackgrounds]
  )

  const generatedPrompt = useMemo(
    () => generateBrandRebrandPrompt(rebrandBrief),
    [rebrandBrief]
  )

  const upsertRoleColor = (role: "primary" | "secondary" | "accent", hex: string) => {
    setColors((prev) => {
      const idx = prev.findIndex((c) => c.role?.toLowerCase() === role)
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, hex_code: hex } : c))
      }
      return [
        ...prev,
        {
          id: `new_${role}_${Date.now()}`,
          name: role.charAt(0).toUpperCase() + role.slice(1),
          role,
          hex_code: hex,
        },
      ]
    })
  }

  const applyRebrandPatch = (patch: {
    name?: string
    short_name?: string
    tagline?: string
    description?: string
    preferred_cta?: string
    primary_color?: string
    secondary_color?: string
    accent_color?: string
    heading_font?: string
    body_font?: string
    tone_of_voice?: string[]
    website?: string
    instagram?: string
    whatsapp?: string
    default_background_id?: string | null
  }) => {
    if (patch.name) setName(patch.name)
    if (patch.short_name !== undefined) setShortName(patch.short_name)
    if (patch.tagline !== undefined) setTagline(patch.tagline)
    if (patch.description !== undefined) setDescription(patch.description)
    if (patch.preferred_cta !== undefined) setPreferredCta(patch.preferred_cta)
    if (patch.primary_color) upsertRoleColor("primary", patch.primary_color)
    if (patch.secondary_color) upsertRoleColor("secondary", patch.secondary_color)
    if (patch.accent_color) upsertRoleColor("accent", patch.accent_color)
    if (patch.heading_font) setHeadingFont(patch.heading_font)
    if (patch.body_font) setBodyFont(patch.body_font)
    if (patch.tone_of_voice) setToneOfVoice(patch.tone_of_voice)
    if (patch.website !== undefined) setWebsite(patch.website)
    if (patch.instagram !== undefined) {
      setInstagram(patch.instagram)
      if (!tiktok) setTiktok(patch.instagram)
    }
    if (patch.whatsapp !== undefined) setWhatsapp(patch.whatsapp)
    if (patch.default_background_id !== undefined) {
      setDefaultBackgroundId(patch.default_background_id)
    }
  }

  const handleGenerateAiRebrand = async () => {
    if (!rebrandBrief.trim()) {
      setNoticeModal({
        title: "Brief Brand Kosong",
        description:
          "Tuliskan deskripsi singkat brand, industri, atau nuansa warna yang diinginkan terlebih dahulu.",
      })
      return
    }
    setIsGeneratingAi(true)
    try {
      const output = await generateBrandRebrandAction(organizationId, rebrandBrief)
      applyRebrandPatch(output)
      setStatusBanner({
        type: "success",
        text: "Identitas Brand dari AI berhasil diterapkan ke form. Klik 'Simpan Brand Settings' untuk menyimpan permanen.",
      })
    } catch (err) {
      setNoticeModal({
        title: "AI Rebranding Gagal",
        description:
          err instanceof Error
            ? err.message
            : "Pastikan API Key Gemini aktif di AI Settings atau gunakan mode Paste JSON Manual.",
      })
    } finally {
      setIsGeneratingAi(false)
    }
  }

  const handleApplyManualJson = () => {
    const parsed = parseBrandRebrandJson(manualJsonInput)
    if (!parsed.ok || !parsed.patch) {
      setNoticeModal({
        title: "JSON Brand Tidak Valid",
        description: parsed.errors.join(" "),
      })
      return
    }
    applyRebrandPatch(parsed.patch)
    setStatusBanner({
      type: "success",
      text: `${parsed.appliedFields.length} atribut brand diperbarui dari JSON (${parsed.appliedFields.join(", ")}). Jangan lupa klik Simpan.`,
    })
    setManualJsonInput("")
  }

  const handleAssetSelected = (asset: Asset) => {
    const summary: LinkedAssetSummary = {
      id: asset.id,
      name: asset.name,
      storage_bucket: asset.storage_bucket,
      storage_path: asset.storage_path,
    }
    if (pickerSlot === "primary-logo") {
      setLogoAsset(summary)
    } else if (pickerSlot === "secondary-logo") {
      setSecondaryLogoAsset(summary)
      setHideRightHeaderLogo(false)
    } else if (pickerSlot === "tagline-logo") {
      setTaglineLogoAsset(summary)
      setHideRightHeaderLogo(false)
    } else if (pickerSlot === "custom-background") {
      const cleanName = asset.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Custom Background"
      const newBg: BrandCustomBackground = {
        id: `bg_${Date.now().toString(36)}`,
        name: cleanName,
        kind: "uploaded",
        assetId: asset.id,
        overlayColor: primaryHex,
        overlayOpacity: 0.45,
        textTone: "auto",
      }
      setCustomBackgrounds((prev) => [...prev, newBg])
      setDefaultBackgroundId(newBg.id)
    }
    setPickerSlot(null)
  }

  const updateSelectedCustomBg = (patch: Partial<BrandCustomBackground>) => {
    if (!defaultBackgroundId) return
    setCustomBackgrounds((prev) =>
      prev.map((bg) => (bg.id === defaultBackgroundId ? { ...bg, ...patch } : bg))
    )
  }

  const removeCustomBg = (bgId: string) => {
    setCustomBackgrounds((prev) => prev.filter((b) => b.id !== bgId))
    if (defaultBackgroundId === bgId) setDefaultBackgroundId(null)
  }

  const handleSwitchProfile = (brandId: string) => {
    if (brandId === initialData?.id) return
    startTransition(async () => {
      try {
        await switchActiveBrand(organizationId, brandId)
        router.refresh()
      } catch (err) {
        setNoticeModal({
          title: "Gagal Mengganti Profil",
          description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        })
      }
    })
  }

  const handleCreateProfile = () => {
    if (!newProfileName.trim()) return
    startTransition(async () => {
      try {
        await createBrandProfile(organizationId, {
          name: newProfileName.trim(),
          tagline: newProfileTagline.trim() || undefined,
        })
        setIsNewProfileOpen(false)
        setNewProfileName("")
        setNewProfileTagline("")
        router.refresh()
      } catch (err) {
        setNoticeModal({
          title: "Gagal Membuat Profil",
          description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        })
      }
    })
  }

  const handleConfirmDeleteProfile = () => {
    if (!pendingDeleteProfile) return
    const target = pendingDeleteProfile
    setPendingDeleteProfile(null)
    startTransition(async () => {
      try {
        await deleteBrandProfile(organizationId, target.id)
        router.refresh()
      } catch (err) {
        setNoticeModal({
          title: "Gagal Menghapus Profil",
          description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        })
      }
    })
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setStatusBanner(null)

    const payload = {
      id: initialData?.id,
      name,
      short_name: shortName || null,
      tagline,
      description,
      preferred_cta: preferredCta,
      tone_of_voice: toneOfVoice,
      forbidden_words: forbiddenWords,
      logo_asset_id: logoAsset?.id || null,
      secondary_logo_asset_id: secondaryLogoAsset?.id || null,
      tagline_logo_asset_id: taglineLogoAsset?.id || null,
      hide_right_header_logo: hideRightHeaderLogo,
      website,
      instagram,
      tiktok,
      facebook,
      whatsapp,
      default_background_id: defaultBackgroundId,
      custom_backgrounds: customBackgrounds,
      colors: colors.map((c, idx) => ({ ...c, sort_order: idx })),
      fonts: [
        { name: "Heading", role: "heading", font_family: headingFont },
        { name: "Body", role: "body", font_family: bodyFont },
      ],
    }

    startTransition(async () => {
      try {
        const res = await upsertBrandKit(organizationId, payload)
        if (res.success) {
          setStatusBanner({
            type: "success",
            text: "Brand Settings berhasil disimpan dan disinkronkan ke seluruh studio.",
          })
          router.refresh()
        }
      } catch (err) {
        setStatusBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Gagal menyimpan pengaturan brand.",
        })
      }
    })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-12">
      <form onSubmit={handleSubmit} className="space-y-6 xl:col-span-7">
        {statusBanner ? (
          <div
            role="status"
            aria-atomic="true"
            className={cn(
              "rounded-2xl border p-4 text-body-sm font-medium",
              statusBanner.type === "success"
                ? "border-emerald-300 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                : "border-error bg-error-container text-on-error-container"
            )}
          >
            {statusBanner.text}
          </div>
        ) : null}

        <section className="clay-surface space-y-4 rounded-3xl border border-outline-variant/20 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-headline-sm font-bold text-on-surface">
                Profil Brand Organisasi
              </h2>
              <p className="text-xs text-on-surface-variant">
                Beralih antar profil brand atau sub-brand kampanye dalam satu klik.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsNewProfileOpen(true)}
              className="gap-1.5 rounded-xl text-xs shadow-none"
            >
              <Plus className="h-3.5 w-3.5" />
              Profil Baru
            </Button>
          </div>

          {brandProfiles.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {brandProfiles.map((prof) => {
                const isActive = prof.id === initialData?.id || Boolean(prof.is_default && !initialData?.id)
                const pColors = Array.isArray(prof.brand_colors) ? prof.brand_colors : []
                return (
                  <div
                    key={prof.id}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all",
                      isActive
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-outline-variant/30 bg-surface-container-low hover:border-primary/40"
                    )}
                  >
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSwitchProfile(prof.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                    >
                      <div className="flex shrink-0 -space-x-1">
                        {(pColors.length > 0 ? pColors.slice(0, 3) : defaultColors).map(
                          (c: any, idx: number) => (
                            <span
                              key={idx}
                              className="h-5 w-5 rounded-full border-2 border-surface"
                              style={{ backgroundColor: c.hex_code }}
                            />
                          )
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-on-surface">
                            {prof.name}
                          </span>
                          {isActive ? (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                              Aktif
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-on-surface-variant">
                          {prof.tagline || prof.website || "Klik untuk aktifkan"}
                        </p>
                      </div>
                    </button>

                    {brandProfiles.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`Hapus profil ${prof.name}`}
                        onClick={() =>
                          setPendingDeleteProfile({ id: prof.id, name: prof.name })
                        }
                        className="rounded-xl p-1.5 text-outline hover:bg-error-container hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          ) : null}
        </section>

        <section className="clay-surface-neural space-y-4 rounded-3xl border border-outline-variant/20 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-secondary" />
              <h2 className="text-headline-sm font-bold text-on-surface">
                AI Brand Architect
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowManualJson((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <FileJson className="h-3.5 w-3.5" />
              {showManualJson ? "Tutup Mode JSON Manual" : "Prompt & Paste JSON Manual"}
            </button>
          </div>

          <div className="space-y-3">
            <label htmlFor="ai-rebrand-brief" className="block text-xs font-semibold text-on-surface-variant">
              Deskripsikan brand, target pasar, karakter warna, atau kontak sosial yang ingin dibangun
            </label>
            <Textarea
              id="ai-rebrand-brief"
              rows={2}
              value={rebrandBrief}
              onChange={(e) => setRebrandBrief(e.target.value)}
              placeholder="Contoh: Agensi transformasi digital B2B bernama Deraly Labs, nuansa indigo & cyan futuristik, website deraly.id, IG @deralylabs..."
            />
            <button
              type="button"
              disabled={isGeneratingAi}
              onClick={() => void handleGenerateAiRebrand()}
              className="clay-button-neural flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white disabled:opacity-60"
            >
              {isGeneratingAi ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Merancang Identitas Brand...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Susun Identitas Brand Otomatis (Gemini AI)
                </>
              )}
            </button>
          </div>

          {showManualJson ? (
            <div className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface">
                  1. Salin Prompt ke AI Eksternal
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(generatedPrompt)
                    setCopiedPrompt(true)
                    setTimeout(() => setCopiedPrompt(false), 2000)
                  }}
                  className="h-8 gap-1.5 rounded-xl text-xs shadow-none"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPrompt ? "Tersalin" : "Salin Prompt"}
                </Button>
              </div>
              <pre className="max-h-28 overflow-auto rounded-xl bg-surface p-2.5 font-mono text-[10.5px] text-on-surface-variant">
                {generatedPrompt}
              </pre>

              <label htmlFor="manual-brand-json" className="block text-xs font-bold text-on-surface">
                2. Tempel Hasil JSON Brand
              </label>
              <Textarea
                id="manual-brand-json"
                rows={3}
                value={manualJsonInput}
                onChange={(e) => setManualJsonInput(e.target.value)}
                placeholder='{ "name": "...", "primary_color": "#4F46E5", "accent_color": "#06B6D4" }'
                className="font-mono text-xs"
              />
              <Button
                type="button"
                size="sm"
                disabled={!manualJsonInput.trim()}
                onClick={handleApplyManualJson}
                className="w-full rounded-xl text-xs"
              >
                Terapkan JSON ke Form
              </Button>
            </div>
          ) : null}
        </section>

        <section className="clay-surface space-y-6 rounded-3xl border border-outline-variant/20 p-6">
          <h2 className="text-headline-sm font-bold text-on-surface">
            Identitas &amp; Logo Header
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(
              [
                {
                  slot: "primary-logo" as const,
                  title: "Logo Utama (Kiri)",
                  hint: "Tampil di semua header",
                  asset: logoAsset,
                  onClear: () => setLogoAsset(null),
                },
                {
                  slot: "secondary-logo" as const,
                  title: "Logo Kanan Atas",
                  hint: hideRightHeaderLogo ? "Disembunyikan" : "Lencana / Partner",
                  asset: secondaryLogoAsset,
                  onClear: () => setSecondaryLogoAsset(null),
                },
                {
                  slot: "tagline-logo" as const,
                  title: "Logo Sekunder 2",
                  hint: "Cadangan kanan atas",
                  asset: taglineLogoAsset,
                  onClear: () => setTaglineLogoAsset(null),
                },
              ] as const
            ).map((item) => (
              <div
                key={item.slot}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-3.5"
              >
                <div className="flex items-start justify-between gap-1">
                  <div>
                    <div className="text-xs font-bold text-on-surface">{item.title}</div>
                    <div className="text-[11px] text-on-surface-variant">{item.hint}</div>
                  </div>
                  {item.slot === "secondary-logo" ? (
                    <button
                      type="button"
                      onClick={() => setHideRightHeaderLogo((v) => !v)}
                      title={
                        hideRightHeaderLogo
                          ? "Tampilkan logo kanan atas"
                          : "Sembunyikan logo kanan atas"
                      }
                      aria-label="Toggle visibilitas logo kanan atas"
                      className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-high"
                    >
                      {hideRightHeaderLogo ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  ) : null}
                </div>

                <div className="flex h-20 items-center justify-center overflow-hidden rounded-xl border border-outline-variant/20 bg-white p-2">
                  {item.asset ? (
                    <img
                      src={getPublicUrl(item.asset.storage_bucket, item.asset.storage_path)}
                      alt={item.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : item.slot === "primary-logo" ? (
                    <img
                      src="/logo-deraly.png"
                      alt="Default Logo"
                      className="max-h-full max-w-full object-contain opacity-65"
                    />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-neutral-400" />
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPickerSlot(item.slot)}
                    className="h-8 flex-1 rounded-xl text-xs shadow-none"
                  >
                    {item.asset ? "Ganti" : "Pilih Aset"}
                  </Button>
                  {item.asset ? (
                    <button
                      type="button"
                      aria-label={`Hapus ${item.title}`}
                      onClick={item.onClear}
                      className="rounded-xl p-1.5 text-error hover:bg-error-container"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="brand-name" className="text-sm font-semibold text-on-surface">
                Nama Brand
              </label>
              <Input
                id="brand-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-short" className="text-sm font-semibold text-on-surface">
                Singkatan
              </label>
              <Input
                id="brand-short"
                value={shortName}
                maxLength={12}
                placeholder="DERALY"
                onChange={(e) => setShortName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="brand-tagline" className="text-sm font-semibold text-on-surface">
                Tagline
              </label>
              <Input
                id="brand-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Marketing Communication Operating System"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-cta" className="text-sm font-semibold text-on-surface">
                CTA Default
              </label>
              <Input
                id="brand-cta"
                value={preferredCta}
                onChange={(e) => setPreferredCta(e.target.value)}
                placeholder="Mulai Sekarang"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-3">
              <label htmlFor="brand-desc" className="text-sm font-semibold text-on-surface">
                Deskripsi Brand
              </label>
              <Textarea
                id="brand-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ringkasan karakter dan nilai utama brand..."
              />
            </div>
          </div>
        </section>

        <section className="clay-surface space-y-6 rounded-3xl border border-outline-variant/20 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-headline-sm font-bold text-on-surface">
              Palet Warna &amp; Tipografi
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setColors([
                  ...colors,
                  {
                    id: `new_${Date.now()}`,
                    name: "Custom",
                    hex_code: "#0F172A",
                    role: "custom",
                  },
                ])
              }
              className="rounded-xl text-xs shadow-none"
            >
              Tambah Warna
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {colors.map((color) => (
              <div
                key={color.id}
                className="group relative flex flex-col gap-2.5 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-3"
              >
                {colors.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Hapus warna ${color.name}`}
                    onClick={() => setColors(colors.filter((c) => c.id !== color.id))}
                    className="absolute -right-2 -top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-error text-white opacity-0 shadow transition-opacity group-hover:opacity-100"
                  >
                    <X size={13} />
                  </button>
                ) : null}

                <div
                  className="relative aspect-square w-full cursor-pointer overflow-hidden rounded-xl border border-outline-variant/20"
                  style={{ backgroundColor: color.hex_code }}
                >
                  <input
                    type="color"
                    aria-label={`Pilih warna ${color.name}`}
                    value={color.hex_code}
                    onChange={(e) =>
                      setColors(
                        colors.map((c) =>
                          c.id === color.id ? { ...c, hex_code: e.target.value } : c
                        )
                      )
                    }
                    className="absolute -left-1/4 -top-1/4 h-[150%] w-[150%] cursor-pointer opacity-0"
                  />
                </div>

                <div className="flex items-center justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      aria-label="Nama warna"
                      value={color.name}
                      onChange={(e) =>
                        setColors(
                          colors.map((c) =>
                            c.id === color.id ? { ...c, name: e.target.value } : c
                          )
                        )
                      }
                      className="w-full truncate bg-transparent text-xs font-bold text-on-surface outline-none focus:border-b focus:border-primary"
                    />
                    <div className="font-mono text-[10.5px] uppercase text-on-surface-variant">
                      {color.hex_code}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Salin kode hex ${color.hex_code}`}
                    onClick={() => {
                      navigator.clipboard.writeText(color.hex_code)
                      setCopiedColor(color.hex_code)
                      setTimeout(() => setCopiedColor(null), 1800)
                    }}
                    className="rounded-lg p-1.5 text-outline hover:bg-primary/10 hover:text-primary"
                  >
                    {copiedColor === color.hex_code ? (
                      <Check size={14} className="text-emerald-500" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-on-surface">Heading Font</label>
              <FontPicker
                value={headingFont}
                onChange={setHeadingFont}
                placeholder="Plus Jakarta Sans"
                options={[...SUPPORTED_BRAND_FONTS]}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-on-surface">Body Font</label>
              <FontPicker
                value={bodyFont}
                onChange={setBodyFont}
                placeholder="Inter"
                options={[...SUPPORTED_BRAND_FONTS]}
              />
            </div>
          </div>
        </section>

        <section className="clay-surface space-y-5 rounded-3xl border border-outline-variant/20 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-headline-sm font-bold text-on-surface">
                Strategi Background Brand
              </h2>
              <p className="text-xs text-on-surface-variant">
                Tentukan latar default global (solid, gradasi, pola, atau gambar dari Asset Library).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {defaultBackgroundId ? (
                <button
                  type="button"
                  onClick={() => setDefaultBackgroundId(null)}
                  className="text-xs font-semibold text-on-surface-variant hover:text-on-surface"
                >
                  Ikuti Default Template
                </button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPickerSlot("custom-background")}
                className="gap-1.5 rounded-xl text-xs shadow-none"
              >
                <Plus className="h-3.5 w-3.5" />
                Gambar dari Asset Library
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {BUILTIN_BRAND_BACKGROUNDS.map((bg) => {
              const active = defaultBackgroundId === bg.id
              const swatchColor =
                bg.useBrandRole === "primary" ? primaryHex : bg.color
              const gradStyle =
                bg.fillType === "gradient"
                  ? {
                      backgroundImage: `linear-gradient(${bg.gradientAngle ?? 135}deg, ${
                        bg.id.startsWith("grad-primary") ? primaryHex : bg.gradientFrom
                      }, ${
                        bg.id === "grad-primary-secondary"
                          ? secondaryHex
                          : bg.id === "grad-primary-accent"
                            ? accentHex
                            : bg.gradientTo
                      })`,
                    }
                  : undefined
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setDefaultBackgroundId(bg.id)}
                  className={cn(
                    "overflow-hidden rounded-2xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "border-primary ring-2 ring-primary/40"
                      : "border-outline-variant/30 hover:border-primary/40"
                  )}
                >
                  <div
                    className="relative h-12 w-full"
                    style={{ backgroundColor: swatchColor, ...gradStyle }}
                  >
                    {active ? (
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-white">
                        Aktif
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate bg-surface-container-low px-2.5 py-1.5 text-[11px] font-semibold text-on-surface">
                    {bg.name}
                  </div>
                </button>
              )
            })}
          </div>

          {customBackgrounds.length > 0 ? (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-on-surface">
                Background Gambar Organisasi ({customBackgrounds.length})
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {customBackgrounds.map((bg) => {
                  const active = defaultBackgroundId === bg.id
                  return (
                    <div
                      key={bg.id}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border transition-all",
                        active
                          ? "border-primary ring-2 ring-primary/40"
                          : "border-outline-variant/30"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setDefaultBackgroundId(bg.id)}
                        className="block w-full text-left"
                      >
                        <div className="relative h-16 w-full bg-slate-900">
                          <img
                            src={`/api/assets/${bg.assetId}/content`}
                            alt={bg.name}
                            className="h-full w-full object-cover"
                          />
                          <div
                            className="absolute inset-0"
                            style={{
                              backgroundColor: bg.overlayColor,
                              opacity: bg.overlayOpacity,
                            }}
                          />
                        </div>
                        <div className="truncate bg-surface-container-low px-2.5 py-1.5 text-xs font-semibold text-on-surface">
                          {bg.name}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus background ${bg.name}`}
                        onClick={() => removeCustomBg(bg.id)}
                        className="absolute right-1.5 top-1.5 rounded-lg bg-black/60 p-1 text-white opacity-0 transition-opacity hover:bg-error group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          {selectedBgItem?.kind === "uploaded" ? (
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="bg-overlay-color" className="text-xs font-semibold text-on-surface">
                  Warna Overlay
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="bg-overlay-color"
                    type="color"
                    value={selectedBgItem.overlayColor}
                    onChange={(e) =>
                      updateSelectedCustomBg({ overlayColor: e.target.value })
                    }
                    className="h-9 w-11 cursor-pointer rounded-xl border border-outline-variant/30 bg-surface p-0.5"
                  />
                  <span className="font-mono text-xs uppercase text-on-surface-variant">
                    {selectedBgItem.overlayColor}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="bg-overlay-opacity" className="text-xs font-semibold text-on-surface">
                  Kepekatan Overlay ({Math.round(selectedBgItem.overlayOpacity * 100)}%)
                </label>
                <input
                  id="bg-overlay-opacity"
                  type="range"
                  min={0}
                  max={85}
                  value={Math.round(selectedBgItem.overlayOpacity * 100)}
                  onChange={(e) =>
                    updateSelectedCustomBg({
                      overlayOpacity: Number(e.target.value) / 100,
                    })
                  }
                  className="mt-2 w-full accent-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Kontras Teks</label>
                <CustomSelect
                  value={selectedBgItem.textTone}
                  onChange={(val) =>
                    updateSelectedCustomBg({
                      textTone: val as "auto" | "light" | "dark",
                    })
                  }
                  options={[
                    { value: "auto", label: "Otomatis" },
                    { value: "light", label: "Teks Terang" },
                    { value: "dark", label: "Teks Gelap" },
                  ]}
                />
              </div>
            </div>
          ) : null}
        </section>

        <section className="clay-surface space-y-5 rounded-3xl border border-outline-variant/20 p-6">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-headline-sm font-bold text-on-surface">
                Kanal Resmi Footer
              </h2>
              <p className="text-xs text-on-surface-variant">
                Otomatis ditampilkan pada footer terkunci di Template Gallery, Desain, dan Motion Video.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="brand-website" className="text-sm font-semibold text-on-surface">
                Website
              </label>
              <Input
                id="brand-website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="deraly.id"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-whatsapp" className="text-sm font-semibold text-on-surface">
                WhatsApp / Kontak
              </label>
              <Input
                id="brand-whatsapp"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812-0000-0000"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-instagram" className="text-sm font-semibold text-on-surface">
                Instagram / Threads
              </label>
              <Input
                id="brand-instagram"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@deraly.id"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="brand-tiktok" className="text-sm font-semibold text-on-surface">
                TikTok
              </label>
              <Input
                id="brand-tiktok"
                value={tiktok}
                onChange={(e) => setTiktok(e.target.value)}
                placeholder="@deraly.id"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="brand-facebook" className="text-sm font-semibold text-on-surface">
                Facebook / LinkedIn Page (Opsional)
              </label>
              <Input
                id="brand-facebook"
                value={facebook}
                onChange={(e) => setFacebook(e.target.value)}
                placeholder="Deraly Innovation Digital"
              />
            </div>
          </div>
        </section>

        <section className="clay-surface space-y-5 rounded-3xl border border-outline-variant/20 p-6">
          <h2 className="text-headline-sm font-bold text-on-surface">
            Panduan Bahasa AI
          </h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-on-surface">Tone of Voice</label>
              <TagsInput
                value={toneOfVoice}
                onChange={setToneOfVoice}
                placeholder="Ketik gaya bahasa lalu Enter..."
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-on-surface">
                Kata Pantangan (Forbidden Words)
              </label>
              <TagsInput
                value={forbiddenWords}
                onChange={setForbiddenWords}
                placeholder="Ketik kata yang dilarang lalu Enter..."
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            isLoading={isPending}
            className="clay-button-primary rounded-2xl px-8 font-bold text-white"
          >
            {isPending ? "Menyimpan..." : "Simpan Brand Settings"}
          </Button>
        </div>
      </form>

      <aside className="xl:col-span-5 xl:sticky xl:top-6">
        <div className="clay-surface overflow-hidden rounded-3xl border border-outline-variant/20 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/20 bg-surface-container-low px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live Brand Preview
            </div>

            <div className="flex rounded-xl border border-outline-variant/30 bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setPreviewTab("slide")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition-colors",
                  previewTab === "slide"
                    ? "bg-primary text-white"
                    : "text-on-surface-variant hover:text-on-surface"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                Slide 4:5
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("video")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition-colors",
                  previewTab === "video"
                    ? "bg-primary text-white"
                    : "text-on-surface-variant hover:text-on-surface"
                )}
              >
                <Film className="h-3.5 w-3.5" />
                Video 9:16
              </button>
            </div>
          </div>

          <div className="p-5">
            {previewTab === "slide" ? (
              <div className="mx-auto max-w-[330px] overflow-hidden rounded-2xl shadow-lg ring-1 ring-outline-variant/30">
                <BrandSlidePreview
                  brand={previewIdentity}
                  forceUseBrandBackground={Boolean(defaultBackgroundId)}
                />
              </div>
            ) : (
              <BrandVideoPreviewLoader brand={previewIdentity} />
            )}

            <p className="mt-4 text-center text-xs text-on-surface-variant">
              Header logo, latar brand, tipografi, dan footer kanal sosial otomatis diterapkan ke seluruh template dan video baru.
            </p>
          </div>
        </div>
      </aside>

      <AssetPickerModal
        isOpen={pickerSlot !== null}
        onClose={() => setPickerSlot(null)}
        onSelectAsset={handleAssetSelected}
        assetTypeFilter="image"
        title={
          pickerSlot === "custom-background"
            ? "Pilih Gambar Background Brand"
            : "Pilih Logo Brand dari Asset Library"
        }
      />

      <AlertModal
        open={isNewProfileOpen}
        onOpenChange={(open) => !open && setIsNewProfileOpen(false)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Buat Profil Brand Baru</AlertModalTitle>
            <AlertModalDescription>
              Tambahkan profil identitas kedua untuk sub-brand, produk khusus, atau kampanye tematik organisasi Anda.
            </AlertModalDescription>
          </AlertModalHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label htmlFor="new-profile-name" className="text-xs font-semibold text-on-surface">
                Nama Profil Brand
              </label>
              <Input
                id="new-profile-name"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Contoh: Deraly Enterprise Summit"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="new-profile-tagline" className="text-xs font-semibold text-on-surface">
                Tagline (Opsional)
              </label>
              <Input
                id="new-profile-tagline"
                value={newProfileTagline}
                onChange={(e) => setNewProfileTagline(e.target.value)}
                placeholder="Annual Digital Leadership Forum"
              />
            </div>
          </div>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              disabled={!newProfileName.trim() || isPending}
              onClick={handleCreateProfile}
            >
              Buat &amp; Aktifkan
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      <AlertModal
        open={pendingDeleteProfile !== null}
        onOpenChange={(open) => !open && setPendingDeleteProfile(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Hapus Profil Brand?</AlertModalTitle>
            <AlertModalDescription>
              Profil &quot;{pendingDeleteProfile?.name}&quot; akan dihapus. Desain dan video yang telah dibuat sebelumnya tidak ikut terhapus.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              onClick={handleConfirmDeleteProfile}
              className="bg-error hover:bg-error/90"
            >
              Hapus Profil
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      <AlertModal
        open={noticeModal !== null}
        onOpenChange={(open) => !open && setNoticeModal(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>{noticeModal?.title}</AlertModalTitle>
            <AlertModalDescription>{noticeModal?.description}</AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalAction onClick={() => setNoticeModal(null)}>
              Mengerti
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  )
}
