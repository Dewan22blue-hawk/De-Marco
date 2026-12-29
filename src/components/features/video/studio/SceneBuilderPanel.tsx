'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  RemotionVisualKind,
  SceneBriefState,
  SceneImageFormat,
  SceneVisualType,
} from '@/lib/video/core/auto-scene-builder';
import type { VideoValidationResult } from '@/lib/video/core/validator';
import type { MotionVideoDocument, VideoScene } from '@/schemas/motion-video';

interface SceneBuilderPanelProps {
  document: MotionVideoDocument;
  activeSceneIndex: number;
  brief: SceneBriefState;
  rawJson: string;
  validation: VideoValidationResult;
  isGeneratingScene: boolean;
  onBriefChange: (patch: Partial<SceneBriefState>) => void;
  onAutoBuildScene: () => void;
  onGenerateSceneWithAI: () => void;
  onOpenAssetPicker: () => void;
  onRawJsonChange: (nextRaw: string) => void;
  onLoadDemo: () => void;
  onExportJson: () => void;
  onApplySingleScene?: (scene: VideoScene) => void;
}

export function SceneBuilderPanel({
  document: doc,
  activeSceneIndex,
  brief,
  rawJson,
  validation,
  isGeneratingScene,
  onBriefChange,
  onAutoBuildScene,
  onGenerateSceneWithAI,
  onOpenAssetPicker,
  onRawJsonChange,
  onLoadDemo,
  onExportJson,
}: SceneBuilderPanelProps) {
  const [mode, setMode] = useState<'scene' | 'json'>('scene');
  const sceneNum = String(activeSceneIndex + 1).padStart(2, '0');
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onRawJsonChange(text);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3 border-b border-outline-variant/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface">
          <FileJson className="h-3.5 w-3.5 text-primary-container" />
          Scene Builder
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
            validation.valid
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-error-container text-on-error-container'
          )}
        >
          {validation.valid ? (
            <>
              <CheckCircle2 className="h-3 w-3" /> Valid
            </>
          ) : (
            <>
              <AlertCircle className="h-3 w-3" /> {validation.errors.length} Error
            </>
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1">
        <button
          type="button"
          onClick={() => setMode('scene')}
          className={cn(
            'rounded-lg py-1.5 text-[11px] font-bold transition-colors',
            mode === 'scene'
              ? 'bg-primary-container text-white shadow-sm'
              : 'text-on-surface-variant hover:text-on-surface'
          )}
        >
          Scene {sceneNum}/{String(doc.scenes.length).padStart(2, '0')}
        </button>
        <button
          type="button"
          onClick={() => setMode('json')}
          className={cn(
            'rounded-lg py-1.5 text-[11px] font-bold transition-colors',
            mode === 'json'
              ? 'bg-surface text-primary-container shadow-sm'
              : 'text-on-surface-variant hover:text-on-surface'
          )}
        >
          Full JSON
        </button>
      </div>

      {mode === 'scene' ? (
        <div className="space-y-2.5">
          <Input
            value={brief.title}
            onChange={(e) => onBriefChange({ title: e.target.value })}
            placeholder={`Judul Scene ${sceneNum}...`}
            className="h-9 rounded-xl text-xs font-medium"
          />
          <Textarea
            rows={2}
            value={brief.discussion}
            onChange={(e) => onBriefChange({ discussion: e.target.value })}
            placeholder="Arahan visual, poin pembahasan, alur 'A -> B -> C', atau metrik..."
            className="min-h-[60px] rounded-xl text-xs"
          />

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1">
            <button
              type="button"
              onClick={() => onBriefChange({ visualType: 'remotion' as SceneVisualType })}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold transition-colors',
                brief.visualType !== 'image'
                  ? 'bg-primary-container text-white'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Zap className="h-3 w-3" /> Remotion
            </button>
            <button
              type="button"
              onClick={() => onBriefChange({ visualType: 'image' as SceneVisualType })}
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold transition-colors',
                brief.visualType === 'image'
                  ? 'bg-secondary text-white'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <ImageIcon className="h-3 w-3" /> Asset Image
            </button>
          </div>

          {brief.visualType !== 'image' ? (
            <div className="space-y-2">
              <CustomSelect
                value={brief.remotionKind}
                onChange={(val) => onBriefChange({ remotionKind: val as RemotionVisualKind })}
                options={[
                  { value: 'auto', label: 'Auto Deteksi Visual' },
                  { value: 'diagram', label: 'Diagram Alur' },
                  { value: 'chart', label: 'Grafik / Chart' },
                  { value: 'code', label: 'Code Editor' },
                  { value: 'typography', label: 'Kinetic Teks + Ikon' },
                ]}
              />
              <Button
                type="button"
                size="sm"
                onClick={onAutoBuildScene}
                className="h-9 w-full gap-1.5 rounded-xl bg-primary-container text-xs font-semibold text-white shadow-none hover:bg-primary"
              >
                <Zap className="h-3.5 w-3.5" />
                Auto-Build Remotion
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <CustomSelect
                value={brief.imageFormat}
                onChange={(val) => onBriefChange({ imageFormat: val as SceneImageFormat })}
                options={[
                  { value: 'illustration', label: 'Foto / Ilustrasi (Cover)' },
                  { value: 'png-cutout', label: 'PNG Cutout (Contain)' },
                ]}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onOpenAssetPicker}
                className="h-9 w-full gap-1.5 rounded-xl text-xs shadow-none"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {brief.imageSrc ? 'Ganti dari Asset Library' : 'Pilih dari Asset Library'}
              </Button>
            </div>
          )}

          <button
            type="button"
            disabled={isGeneratingScene}
            onClick={onGenerateSceneWithAI}
            className="clay-button-neural flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
          >
            {isGeneratingScene ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating Scene...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Generate Scene via AI Deraly
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportFile}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 gap-1 rounded-xl text-[11px] shadow-none"
            >
              <Upload className="h-3.5 w-3.5" /> Import .json
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onLoadDemo}
              className="h-8 gap-1 rounded-xl text-[11px] shadow-none"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary-container" /> Demo Deraly
            </Button>
          </div>
          <div className="flex items-center justify-between text-[10.5px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <Code2 className="h-3 w-3" /> Raw JSON
            </span>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1 font-semibold text-primary-container hover:underline"
            >
              <Download className="h-3 w-3" /> Export
            </button>
          </div>
          <Textarea
            value={rawJson}
            onChange={(e) => onRawJsonChange(e.target.value)}
            rows={8}
            className="min-h-[160px] rounded-xl font-mono text-[10.5px]"
          />
          {!validation.valid ? (
            <div className="space-y-0.5 rounded-xl border border-error/30 bg-error-container/60 p-2 text-[10.5px] text-on-error-container">
              {validation.errors.slice(0, 3).map((err, i) => (
                <div key={i}>
                  <span className="font-mono font-bold">[{err.path}]</span> {err.message}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
