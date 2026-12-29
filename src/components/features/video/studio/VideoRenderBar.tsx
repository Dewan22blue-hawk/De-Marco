'use client';

import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  Film,
  Loader2,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import type {
  BrowserRenderProgress,
  BrowserRenderQuality,
} from '@/lib/video/browser-render';
import type { CompiledTimeline } from '@/lib/video/core/compiler';
import { formatTimecode } from '@/lib/video/core/timeline';

interface VideoRenderBarProps {
  timeline: CompiledTimeline;
  isValid: boolean;
  quality: BrowserRenderQuality;
  renderProgress: BrowserRenderProgress | null;
  hasRenderedResult: boolean;
  isSavingToAssets: boolean;
  onChangeQuality: (q: BrowserRenderQuality) => void;
  onStartRender: () => void;
  onCancelRender: () => void;
  onSaveToAssetLibrary: () => void;
  onExportJson: () => void;
}

export function VideoRenderBar({
  timeline,
  isValid,
  quality,
  renderProgress,
  hasRenderedResult,
  isSavingToAssets,
  onChangeQuality,
  onStartRender,
  onCancelRender,
  onSaveToAssetLibrary,
  onExportJson,
}: VideoRenderBarProps) {
  const isRunning =
    renderProgress?.phase === 'preparing' ||
    renderProgress?.phase === 'capturing' ||
    renderProgress?.phase === 'encoding';

  return (
    <div className="clay-surface flex flex-col gap-3 rounded-3xl border border-outline-variant/20 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-on-surface-variant">
        <span className="rounded-full bg-surface-container px-2.5 py-1">
          {formatTimecode(timeline.totalDurationSec)}
        </span>
        <span className="rounded-full bg-surface-container px-2.5 py-1">
          {timeline.width}×{timeline.height}
        </span>
        <span className="rounded-full bg-surface-container px-2.5 py-1">
          {timeline.fps} FPS
        </span>
      </div>

      {renderProgress ? (
        <div className="flex min-w-[200px] flex-1 items-center gap-2 lg:max-w-md">
          {isRunning ? (
            <div className="w-full space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-primary-container">
                <span className="flex items-center gap-1.5 truncate">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {renderProgress.message}
                </span>
                <span className="font-mono">{Math.round(renderProgress.progress * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full bg-primary-container transition-all"
                  style={{ width: `${Math.max(4, Math.round(renderProgress.progress * 100))}%` }}
                />
              </div>
            </div>
          ) : renderProgress.phase === 'done' ? (
            <div className="flex items-center gap-1.5 truncate rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{renderProgress.message}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 truncate rounded-xl bg-error-container px-3 py-1.5 text-xs font-semibold text-on-error-container">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="truncate">{renderProgress.error || renderProgress.message}</span>
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-40">
          <CustomSelect
            value={quality}
            disabled={isRunning}
            onChange={(val) => onChangeQuality(val as BrowserRenderQuality)}
            options={[
              { value: '540p', label: '540p Cepat (20fps)' },
              { value: '720p', label: '720p HD (24fps)' },
              { value: '1080p', label: '1080p Full (30fps)' },
            ]}
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExportJson}
          className="h-10 gap-1.5 rounded-xl text-xs shadow-none"
        >
          <Download className="h-3.5 w-3.5" />
          JSON
        </Button>

        {hasRenderedResult && !isRunning ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isSavingToAssets}
            onClick={onSaveToAssetLibrary}
            className="h-10 gap-1.5 rounded-xl text-xs shadow-none"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            Simpan ke Asset
          </Button>
        ) : null}

        {isRunning ? (
          <Button
            type="button"
            size="sm"
            onClick={onCancelRender}
            className="h-10 gap-1.5 rounded-xl bg-error text-xs text-white shadow-none hover:bg-error/90"
          >
            <Square className="h-3.5 w-3.5" />
            Batal
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={!isValid}
            onClick={onStartRender}
            className="clay-button-primary h-10 gap-1.5 rounded-xl px-4 text-xs font-semibold text-white"
          >
            <Film className="h-3.5 w-3.5" />
            Render Video
          </Button>
        )}
      </div>
    </div>
  );
}
