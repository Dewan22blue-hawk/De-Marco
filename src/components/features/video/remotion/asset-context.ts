import React from 'react';
import type { VideoBrandOverlay } from '@/lib/video/brand-adapter';

export interface VideoRuntimeContextValue {
  /** Pre-resolved data: URLs keyed by Deraly asset UUID (used during browser rendering) */
  assetOverrides?: Record<string, string>;
  /** Active Deraly Brand Kit overlay for header/footer */
  brand?: VideoBrandOverlay;
}

export const VideoRuntimeContext = React.createContext<VideoRuntimeContextValue>({});
