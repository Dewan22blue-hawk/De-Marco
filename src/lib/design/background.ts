import React from 'react';

export type DesignBackground = {
  assetId?: string | null;
  color?: string | null;
  fit?: string | null;
};

/**
 * Generates CSS properties for a design background.
 * 
 * @param bg The background configuration
 * @param assetMap Map of asset IDs to their public URLs
 * @returns React.CSSProperties
 */
export function getBackgroundStyle(
  bg: DesignBackground | null | undefined,
  assetMap: Record<string, { url: string }> = {}
): React.CSSProperties {
  if (!bg) return { backgroundColor: '#ffffff' };

  const style: React.CSSProperties = {
    backgroundColor: bg.color || '#ffffff',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
  };

  if (bg.assetId && assetMap[bg.assetId]?.url) {
    style.backgroundImage = `url(${assetMap[bg.assetId].url})`;
    
    // Map fit values to CSS backgroundSize
    switch (bg.fit) {
      case 'cover':
        style.backgroundSize = 'cover';
        break;
      case 'contain':
        style.backgroundSize = 'contain';
        break;
      case 'fill':
        style.backgroundSize = '100% 100%';
        break;
      case 'none':
        style.backgroundSize = 'auto';
        style.backgroundRepeat = 'repeat'; // Allow tiling for 'none' fit if desired, or keep centered
        break;
      default:
        style.backgroundSize = 'cover';
    }
  }

  return style;
}

export const BACKGROUND_FIT_OPTIONS = [
  { value: 'cover', label: 'Cover (penuh, crop)' },
  { value: 'contain', label: 'Contain (muat seluruh)' },
  { value: 'fill', label: 'Fill (stretch)' },
  { value: 'none', label: 'None (original/tiled)' }
];
