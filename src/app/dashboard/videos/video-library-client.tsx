'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  Copy,
  Film,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  archiveVideoProject,
  deleteVideoProject,
  duplicateVideoProject,
} from '@/app/dashboard/videos/actions';
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  AlertModalDescription,
  AlertModalFooter,
  AlertModalHeader,
  AlertModalTitle,
} from '@/components/ui/alert-modal';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import { Input } from '@/components/ui/input';
import { formatTimecode } from '@/lib/video/core/timeline';

export interface VideoProjectSummary {
  id: string;
  title: string;
  status: string;
  aspect_ratio: string;
  width: number;
  height: number;
  fps: number;
  duration_seconds: number;
  current_version: number;
  rendered_asset_id: string | null;
  thumbnail_asset_id: string | null;
  campaign?: { id: string; name: string } | null;
  updated_at: string;
}

export function VideoLibraryClient({
  initialProjects,
}: {
  initialProjects: VideoProjectSummary[];
}) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [search, setSearch] = useState('');
  const [ratioFilter, setRatioFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<VideoProjectSummary | null>(null);
  const [notice, setNotice] = useState<{ title: string; description: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const matchSearch = !q || p.title.toLowerCase().includes(q);
      const matchRatio = ratioFilter === 'all' || p.aspect_ratio === ratioFilter;
      return matchSearch && matchRatio;
    });
  }, [projects, search, ratioFilter]);

  const handleDuplicate = async (p: VideoProjectSummary) => {
    setBusyId(p.id);
    try {
      const res = await duplicateVideoProject(p.id);
      if (res.project) {
        setProjects((prev) => [res.project as VideoProjectSummary, ...prev]);
        router.refresh();
      }
    } catch (err) {
      setNotice({
        title: 'Gagal Duplikasi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (p: VideoProjectSummary) => {
    setBusyId(p.id);
    try {
      await archiveVideoProject(p.id);
      setProjects((prev) => prev.filter((item) => item.id !== p.id));
      router.refresh();
    } catch (err) {
      setNotice({
        title: 'Gagal Mengarsipkan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    setBusyId(target.id);
    try {
      await deleteVideoProject(target.id);
      setProjects((prev) => prev.filter((item) => item.id !== target.id));
      router.refresh();
    } catch (err) {
      setNotice({
        title: 'Gagal Menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="clay-surface flex flex-col gap-4 rounded-3xl border border-outline-variant/20 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-headline-md font-bold text-on-surface">
            <Film className="h-6 w-6 text-primary-container" />
            Motion Studio
          </h1>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            Buat video motion graphics berbasis Remotion yang otomatis terhubung ke Brand Kit &amp; Asset Library.
          </p>
        </div>

        <Link
          href="/dashboard/videos/new"
          className="clay-button-primary inline-flex h-11 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          Buat Motion Video
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari proyek video..."
            className="h-11 rounded-2xl pl-10"
          />
        </div>
        <div className="w-full sm:w-48">
          <CustomSelect
            value={ratioFilter}
            onChange={setRatioFilter}
            options={[
              { value: 'all', label: 'Semua Rasio' },
              { value: '9:16', label: '9:16 Reels / Shorts' },
              { value: '16:9', label: '16:9 YouTube' },
              { value: '1:1', label: '1:1 Feed' },
              { value: '4:5', label: '4:5 Portrait' },
            ]}
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="clay-surface flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/40 px-6 py-16 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-container/10 text-primary-container">
            <Sparkles className="h-8 w-8" />
          </div>
          <h2 className="text-headline-sm font-bold text-on-surface">
            Belum ada proyek Motion Video
          </h2>
          <p className="mt-1 max-w-md text-body-sm text-on-surface-variant">
            Mulai dari wizard AI Storyboard atau gunakan template demo yang langsung terhubung dengan Brand Kit organisasi Anda.
          </p>
          <Link
            href="/dashboard/videos/new"
            className="clay-button-primary mt-6 inline-flex h-11 items-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Buat Video Pertama
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((proj) => (
            <div
              key={proj.id}
              className="clay-surface group flex flex-col overflow-hidden rounded-3xl border border-outline-variant/20 transition-transform hover:-translate-y-0.5"
            >
              <Link
                href={`/dashboard/videos/${proj.id}`}
                className="relative flex aspect-video items-center justify-center overflow-hidden bg-slate-950"
              >
                {proj.thumbnail_asset_id ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/assets/${proj.thumbnail_asset_id}/content`}
                    alt={proj.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Film className="h-10 w-10 text-indigo-400/70" />
                )}
                <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-white backdrop-blur-sm">
                  {proj.aspect_ratio} • {formatTimecode(Number(proj.duration_seconds) || 0)}
                </span>
                {proj.rendered_asset_id ? (
                  <span className="absolute right-3 top-3 rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    Rendered
                  </span>
                ) : null}
              </Link>

              <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                  <Link
                    href={`/dashboard/videos/${proj.id}`}
                    className="line-clamp-1 text-base font-bold text-on-surface hover:text-primary-container"
                  >
                    {proj.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    v{proj.current_version} • {proj.width}×{proj.height} @ {proj.fps}fps
                    {proj.campaign?.name ? ` • ${proj.campaign.name}` : ''}
                  </p>
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <Link
                    href={`/dashboard/videos/${proj.id}`}
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-xl bg-primary-container/10 text-xs font-bold text-primary-container hover:bg-primary-container/20"
                  >
                    Buka Studio
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busyId === proj.id}
                    onClick={() => void handleDuplicate(proj)}
                    aria-label="Duplikasi proyek"
                    className="h-9 w-9 rounded-xl"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busyId === proj.id}
                    onClick={() => void handleArchive(proj)}
                    aria-label="Arsipkan proyek"
                    className="h-9 w-9 rounded-xl"
                  >
                    <Archive className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busyId === proj.id}
                    onClick={() => setPendingDelete(proj)}
                    aria-label="Hapus proyek"
                    className="h-9 w-9 rounded-xl text-error hover:bg-error-container"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AlertModal
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>Hapus Proyek Video?</AlertModalTitle>
            <AlertModalDescription>
              Proyek &quot;{pendingDelete?.title}&quot; akan dihapus dari Motion Studio. Video yang sudah disimpan ke Asset Library tetap aman.
            </AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalCancel>Batal</AlertModalCancel>
            <AlertModalAction
              onClick={() => void confirmDelete()}
              className="bg-error hover:bg-error/90"
            >
              Hapus
            </AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>

      <AlertModal open={notice !== null} onOpenChange={(open) => !open && setNotice(null)}>
        <AlertModalContent>
          <AlertModalHeader>
            <AlertModalTitle>{notice?.title}</AlertModalTitle>
            <AlertModalDescription>{notice?.description}</AlertModalDescription>
          </AlertModalHeader>
          <AlertModalFooter>
            <AlertModalAction onClick={() => setNotice(null)}>OK</AlertModalAction>
          </AlertModalFooter>
        </AlertModalContent>
      </AlertModal>
    </div>
  );
}
