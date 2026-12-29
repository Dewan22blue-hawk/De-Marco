"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  BookmarkPlus,
  Film,
  Layers,
  Loader2,
  Maximize2,
  Palette,
  Search,
} from "lucide-react"
import {
  createDesignFromGalleryBlueprint,
  saveGalleryBlueprintToMyTemplates,
} from "./actions"
import {
  BrandSlidePreview,
  type BrandPreviewIdentity,
} from "@/components/features/brand/BrandSlidePreview"
import {
  AlertModal,
  AlertModalAction,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from "@/components/ui/alert-modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { storeDesignBrief } from "@/lib/design/content-brief"
import {
  GALLERY_BLUEPRINTS,
  getGalleryCategories,
  type GalleryTemplateBlueprint,
} from "@/lib/templates/gallery-registry"
import { cn } from "@/lib/utils"

interface TemplateGallerySectionProps {
  brand: BrandPreviewIdentity
  onSavedToMyTemplates?: () => void
}

export function TemplateGallerySection({
  brand,
  onSavedToMyTemplates,
}: TemplateGallerySectionProps) {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState("Semua")
  const [query, setQuery] = useState("")
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<{
    title: string
    description: string
  } | null>(null)

  const categories = useMemo(() => ["Semua", ...getGalleryCategories()], [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GALLERY_BLUEPRINTS.filter((tpl) => {
      const matchCat =
        selectedCategory === "Semua" || tpl.category === selectedCategory
      const matchQuery =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q)
      return matchCat && matchQuery
    })
  }, [selectedCategory, query])

  const handleUseInDesigns = async (tpl: GalleryTemplateBlueprint) => {
    setBusyKey(`use:${tpl.id}`)
    try {
      const res = await createDesignFromGalleryBlueprint(tpl.id)
      router.push(`/dashboard/designs/${res.designId}`)
    } catch (err) {
      setNotice({
        title: "Gagal Membuka Desain",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat membuat desain.",
      })
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveToLibrary = async (tpl: GalleryTemplateBlueprint) => {
    setBusyKey(`save:${tpl.id}`)
    try {
      await saveGalleryBlueprintToMyTemplates(tpl.id)
      router.refresh()
      setNotice({
        title: "Disimpan ke My Templates",
        description: `Blueprint "${tpl.name}" berhasil disalin ke tab My Templates organisasi Anda.`,
      })
      onSavedToMyTemplates?.()
    } catch (err) {
      setNotice({
        title: "Gagal Menyimpan Template",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat menyalin template.",
      })
    } finally {
      setBusyKey(null)
    }
  }

  const handleOpenInMotionVideo = (tpl: GalleryTemplateBlueprint) => {
    storeDesignBrief({
      title: tpl.previewContent.headline,
      body: [
        tpl.previewContent.subtitle,
        ...(tpl.previewContent.bullets ?? []),
      ].join("\n"),
      cta: tpl.previewContent.cta,
      content_type: "reel",
      platform: "instagram",
    })
    router.push("/dashboard/videos/new")
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
          <span>Pratinjau tersinkronisasi dengan Brand aktif:</span>
          <Link
            href="/dashboard/brand"
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/30 bg-surface-container-low px-3 py-1 font-bold text-on-surface hover:border-primary"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: brand.primaryColor }}
            />
            {brand.name}
          </Link>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau kategori blueprint..."
            aria-label="Cari blueprint di Template Gallery"
            className="h-11 rounded-2xl pl-10"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => {
          const active = selectedCategory === cat
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active
                  ? "bg-primary text-white shadow-sm"
                  : "bg-surface-container-low text-on-surface hover:bg-surface-container"
              )}
            >
              {cat}
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="clay-surface flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/30 p-12 text-center">
          <h3 className="text-headline-sm font-bold text-on-surface">
            Blueprint tidak ditemukan
          </h3>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            Ubah kata kunci pencarian atau pilih kategori lain.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => {
            const isUsing = busyKey === `use:${tpl.id}`
            const isSaving = busyKey === `save:${tpl.id}`
            return (
              <article
                key={tpl.id}
                className="clay-surface flex flex-col overflow-hidden rounded-3xl border border-outline-variant/20 transition-shadow hover:shadow-lg"
              >
                <div className="flex items-center justify-center bg-surface-container-low p-5">
                  <div className="w-full max-w-[235px] overflow-hidden rounded-2xl shadow-md ring-1 ring-black/10">
                    <BrandSlidePreview brand={brand} blueprint={tpl} />
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-on-surface [text-wrap:balance]">
                        {tpl.name}
                      </h3>
                      <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                        {tpl.category}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                      {tpl.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container-low px-2 py-1">
                        <Layers className="h-3 w-3" />
                        {tpl.slideCount} slide
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-surface-container-low px-2 py-1">
                        <Maximize2 className="h-3 w-3" />
                        {tpl.aspectRatioLabel} ({tpl.width}×{tpl.height})
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-outline-variant/20 pt-3.5">
                    <Button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleUseInDesigns(tpl)}
                      className="clay-button-primary h-10 w-full gap-2 rounded-xl text-xs font-bold text-white"
                    >
                      {isUsing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Palette className="h-3.5 w-3.5" />
                      )}
                      Gunakan Template
                    </Button>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyKey !== null}
                        onClick={() => void handleSaveToLibrary(tpl)}
                        className="h-9 gap-1.5 rounded-xl text-[11px] font-semibold shadow-none"
                      >
                        {isSaving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        )}
                        Simpan Blueprint
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyKey !== null}
                        onClick={() => handleOpenInMotionVideo(tpl)}
                        className="h-9 gap-1.5 rounded-xl text-[11px] font-semibold shadow-none"
                      >
                        <Film className="h-3.5 w-3.5" />
                        Motion Video
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <AlertModal
        open={notice !== null}
        onOpenChange={(open) => !open && setNotice(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>{notice?.title}</AlertModalTitle>
            <AlertModalDescription>{notice?.description}</AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalAction onClick={() => setNotice(null)}>
              Mengerti
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  )
}
