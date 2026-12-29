'use client';

import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Code2,
  Copy,
  Film,
  Image as ImageIcon,
  Layers,
  Network,
  Plus,
  Shapes,
  Trash2,
  Type,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/custom-select';
import { cn } from '@/lib/utils';
import type { CompiledTimeline } from '@/lib/video/core/compiler';
import { formatTimecode } from '@/lib/video/core/timeline';
import type { VideoLayer } from '@/schemas/motion-video';

interface SceneLayerListProps {
  timeline: CompiledTimeline;
  activeSceneIndex: number;
  selectedLayerId: string | null;
  onSelectScene: (index: number, seekPlayer?: boolean) => void;
  onAddScene: () => void;
  onDuplicateScene: (index: number) => void;
  onDeleteScene: (index: number) => void;
  onMoveScene: (index: number, dir: -1 | 1) => void;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: (type: VideoLayer['type']) => void;
  onDeleteLayer: (layerId: string) => void;
}

const LAYER_ICONS: Record<VideoLayer['type'], React.ReactNode> = {
  text: <Type className="h-3.5 w-3.5" />,
  shape: <Shapes className="h-3.5 w-3.5" />,
  image: <ImageIcon className="h-3.5 w-3.5" />,
  diagram: <Network className="h-3.5 w-3.5" />,
  chart: <BarChart3 className="h-3.5 w-3.5" />,
  code: <Code2 className="h-3.5 w-3.5" />,
};

function summarizeLayer(layer: VideoLayer): string {
  switch (layer.type) {
    case 'text':
      return layer.text.slice(0, 28);
    case 'shape':
      return `Shape: ${layer.shape}`;
    case 'image':
      return layer.mediaType === 'icon' ? `Icon: ${layer.iconName ?? 'icon'}` : 'Media Asset';
    case 'diagram':
      return `${layer.variant} (${layer.nodes.length} node)`;
    case 'chart':
      return `${layer.variant} (${layer.data.length} data)`;
    case 'code':
      return layer.filename || layer.language || 'Code block';
  }
}

export function SceneLayerList({
  timeline,
  activeSceneIndex,
  selectedLayerId,
  onSelectScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onSelectLayer,
  onAddLayer,
  onDeleteLayer,
}: SceneLayerListProps) {
  const activeScene = timeline.scenes[activeSceneIndex] ?? timeline.scenes[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-outline-variant/20 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
          <Film className="h-3.5 w-3.5 text-primary-container" />
          Scenes ({timeline.scenes.length})
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 rounded-xl px-2.5 text-[11px] shadow-none"
          disabled={timeline.scenes.length >= 30}
          onClick={onAddScene}
        >
          <Plus className="h-3 w-3" />
          Scene
        </Button>
      </div>

      <div className="max-h-[48%] space-y-1.5 overflow-y-auto border-b border-outline-variant/20 p-2.5">
        {timeline.scenes.map((scene, idx) => {
          const active = idx === activeSceneIndex;
          return (
            <div
              key={scene.id}
              onClick={() => onSelectScene(idx, true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectScene(idx, true);
              }}
              className={cn(
                'cursor-pointer rounded-2xl border p-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                active
                  ? 'border-primary-container bg-primary-container/10 shadow-sm'
                  : 'border-outline-variant/20 bg-surface-container-low hover:bg-surface-container'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-outline-variant/40"
                    style={{ backgroundColor: scene.background }}
                  />
                  <span className="truncate text-xs font-bold text-on-surface">
                    {String(idx + 1).padStart(2, '0')}. {scene.name}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10.5px] font-bold text-primary-container">
                  {scene.durationSec}s
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-on-surface-variant">
                <span>
                  {formatTimecode(scene.startFrame / timeline.fps)} • {scene.layers.length} layer
                </span>
                <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveScene(idx, -1)}
                    aria-label="Naikkan urutan scene"
                    className="rounded-lg p-1 hover:bg-surface-container-high disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === timeline.scenes.length - 1}
                    onClick={() => onMoveScene(idx, 1)}
                    aria-label="Turunkan urutan scene"
                    className="rounded-lg p-1 hover:bg-surface-container-high disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={timeline.scenes.length >= 30}
                    onClick={() => onDuplicateScene(idx)}
                    aria-label="Duplikasi scene"
                    className="rounded-lg p-1 hover:bg-surface-container-high disabled:opacity-30"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={timeline.scenes.length <= 1}
                    onClick={() => onDeleteScene(idx)}
                    aria-label="Hapus scene"
                    className="rounded-lg p-1 hover:bg-error-container hover:text-error disabled:opacity-30"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Scene Layers */}
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 bg-surface-container-low/60 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
          <Layers className="h-3.5 w-3.5 text-primary-container" />
          Layers ({activeScene?.layers.length ?? 0})
        </div>
        <div className="w-28">
          <CustomSelect
            value=""
            onChange={(val) => {
              if (val) onAddLayer(val as VideoLayer['type']);
            }}
            placeholder="+ Layer"
            options={[
              { value: 'text', label: 'Text' },
              { value: 'shape', label: 'Shape' },
              { value: 'image', label: 'Icon / Image' },
              { value: 'diagram', label: 'Diagram' },
              { value: 'chart', label: 'Chart' },
              { value: 'code', label: 'Code' },
            ]}
            className="text-xs"
          />
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {activeScene?.layers.map((layer) => {
          const isSelected = layer.id === selectedLayerId;
          return (
            <div
              key={layer.id}
              onClick={() => onSelectLayer(layer.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectLayer(layer.id);
              }}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isSelected
                  ? 'border-primary-container bg-primary-container/10 text-on-surface'
                  : 'border-outline-variant/20 bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-primary-container">{LAYER_ICONS[layer.type]}</span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-on-surface">
                    {summarizeLayer(layer)}
                  </div>
                  <div className="truncate font-mono text-[10px] text-on-surface-variant/80">
                    {layer.id} • {layer.animation?.in ?? 'fade-in'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={(activeScene?.layers.length ?? 0) <= 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteLayer(layer.id);
                }}
                aria-label="Hapus layer"
                className="rounded-lg p-1 text-on-surface-variant hover:bg-error-container hover:text-error disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
