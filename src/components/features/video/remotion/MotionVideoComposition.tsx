/* eslint-disable @next/next/no-img-element */
import React, { useContext, useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  Series,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { getDeralyAssetProxyUrl } from '@/lib/video/brand-adapter';
import { compileVideoTimeline } from '@/lib/video/core/compiler';
import { extractDeralyAssetId, type MotionVideoDocument } from '@/schemas/motion-video';
import { VideoRuntimeContext } from './asset-context';
import { SceneRenderer } from './SceneRenderer';

const ResolvedDeralyAudio: React.FC<{
  src: string;
  volume?: number;
  loop?: boolean;
}> = ({ src, volume = 1, loop = false }) => {
  const runtime = useContext(VideoRuntimeContext);
  const assetId = extractDeralyAssetId(src);
  const finalSrc = assetId
    ? runtime.assetOverrides?.[assetId] || getDeralyAssetProxyUrl(assetId)
    : '';
  if (!finalSrc) return null;
  return <Audio src={finalSrc} volume={volume} loop={loop} />;
};

function isBgLightHex(hex?: string): boolean {
  if (!hex) return false;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.58;
}

export interface MotionVideoCompositionProps {
  document: MotionVideoDocument;
}

export const MotionVideoComposition: React.FC<MotionVideoCompositionProps> = ({
  document: doc,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const runtime = useContext(VideoRuntimeContext);

  const timeline = useMemo(() => compileVideoTimeline(doc), [doc]);
  const animationStyle = doc.config.animationStyle ?? 'tech-dynamic';
  const subtitleStyle = doc.config.subtitleStyle ?? 'karaoke';
  const showBrandOverlay =
    doc.config.showBrandOverlay !== false && Boolean(runtime.brand?.enabled);

  const currentScene = useMemo(
    () => timeline.scenes.find((sc) => frame >= sc.startFrame && frame < sc.endFrame),
    [timeline.scenes, frame]
  );

  const activeLegacySubtitle = useMemo(() => {
    if (subtitleStyle === 'off' || currentScene?.subtitle) return undefined;
    return timeline.subtitles.find(
      (cue) => frame >= cue.startFrame && frame <= cue.endFrame
    );
  }, [subtitleStyle, currentScene?.subtitle, timeline.subtitles, frame]);

  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100);
  const voStartFrame = doc.audio?.voiceover?.startSec
    ? Math.max(0, Math.round(doc.audio.voiceover.startSec * fps))
    : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: doc.config.background,
        fontFamily: `"${doc.theme.font}", Inter, system-ui, sans-serif`,
      }}
    >
      {doc.audio?.bgm?.src ? (
        <ResolvedDeralyAudio
          src={doc.audio.bgm.src}
          volume={doc.audio.bgm.volume ?? 0.3}
          loop={doc.audio.bgm.loop ?? true}
        />
      ) : null}

      {doc.audio?.voiceover?.src ? (
        <Sequence from={voStartFrame}>
          <ResolvedDeralyAudio
            src={doc.audio.voiceover.src}
            volume={doc.audio.voiceover.volume ?? 0.95}
          />
        </Sequence>
      ) : null}

      <Series>
        {timeline.scenes.map((scene) => (
          <Series.Sequence key={scene.id} durationInFrames={scene.durationInFrames}>
            <SceneRenderer
              scene={scene}
              theme={doc.theme}
              animationStyle={animationStyle}
              subtitleStyle={subtitleStyle}
            />
          </Series.Sequence>
        ))}
      </Series>

      {activeLegacySubtitle ? (
        <div
          style={{
            position: 'absolute',
            left: height > width ? 52 : 56,
            right: height > width ? 120 : 56,
            bottom: height > width ? Math.round(height * 0.19) : 84,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 80,
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.86)',
              border: '1.5px solid rgba(255, 255, 255, 0.16)',
              borderRadius: 14,
              padding: '14px 26px',
              color: '#F8FAFC',
              fontSize: 30,
              fontWeight: 600,
              lineHeight: 1.35,
              textAlign: 'center',
              maxWidth: '92%',
            }}
          >
            {activeLegacySubtitle.text}
          </div>
        </div>
      ) : null}

      {showBrandOverlay && runtime.brand ? (() => {
        const b = runtime.brand;
        const sceneLight = isBgLightHex(currentScene?.background ?? doc.config.background);
        const textCol = sceneLight ? '#0B1C30' : '#F8FAFC';
        const pillBg = sceneLight ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.62)';
        const pillBorder = sceneLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.16)';
        const sceneNum = currentScene ? currentScene.index + 1 : 1;

        return (
          <>
            <div
              style={{
                position: 'absolute',
                top: 32,
                left: 44,
                right: 44,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                pointerEvents: 'none',
                zIndex: 85,
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '10px 18px',
                  borderRadius: 999,
                  backgroundColor: pillBg,
                  border: `1.5px solid ${pillBorder}`,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                }}
              >
                {b.logoUrl ? (
                  <img
                    src={b.logoUrl}
                    crossOrigin="anonymous"
                    alt={b.shortName}
                    style={{
                      height: 36,
                      width: 'auto',
                      maxWidth: 110,
                      objectFit: 'contain',
                      borderRadius: 8,
                      display: 'block',
                    }}
                  />
                ) : null}
                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, color: textCol }}>
                    {b.name}
                  </span>
                  {b.tagline ? (
                    <span
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        color: sceneLight ? '#475569' : 'rgba(248,250,252,0.75)',
                      }}
                    >
                      {b.tagline}
                    </span>
                  ) : null}
                </div>
              </div>

              <div
                style={{
                  padding: '9px 18px',
                  borderRadius: 999,
                  backgroundColor: pillBg,
                  border: `1.5px solid ${pillBorder}`,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 18,
                  fontWeight: 800,
                  color: b.accentColor || doc.theme.accent,
                }}
              >
                {String(sceneNum).padStart(2, '0')} / {String(timeline.scenes.length).padStart(2, '0')}
              </div>
            </div>

            <div
              style={{
                position: 'absolute',
                left: 48,
                right: 48,
                bottom: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pointerEvents: 'none',
                zIndex: 85,
                fontSize: 19,
                fontWeight: 600,
                color: sceneLight ? 'rgba(15,23,42,0.72)' : 'rgba(248,250,252,0.72)',
              }}
            >
              <span>{b.website || b.name}</span>
              <span>{b.contact}</span>
            </div>
          </>
        );
      })() : null}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 8,
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          zIndex: 90,
        }}
      >
        <div
          style={{
            width: `${progressPct.toFixed(2)}%`,
            height: '100%',
            backgroundColor: doc.theme.accent,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
