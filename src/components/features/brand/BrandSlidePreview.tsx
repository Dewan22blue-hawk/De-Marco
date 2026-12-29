/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  buildPatternOverlayStyle,
  findBrandBackground,
  resolveBackgroundAppearance,
} from "@/lib/brand/backgrounds";
import type { BrandCustomBackground } from "@/schemas/brand";
import type { GalleryTemplateBlueprint } from "@/lib/templates/gallery-registry";

export interface BrandPreviewIdentity {
  name: string;
  shortName?: string | null;
  tagline?: string | null;
  preferredCta?: string | null;
  logoUrl?: string | null;
  secondaryLogoUrl?: string | null;
  taglineLogoUrl?: string | null;
  hideRightHeaderLogo?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  website?: string | null;
  instagram?: string | null;
  tiktok?: string | null;
  whatsapp?: string | null;
  defaultBackgroundId?: string | null;
  customBackgrounds?: BrandCustomBackground[];
}

interface BrandSlidePreviewProps {
  brand: BrandPreviewIdentity;
  blueprint?: GalleryTemplateBlueprint;
  forceUseBrandBackground?: boolean;
  className?: string;
}

export function BrandSlidePreview({
  brand,
  blueprint,
  forceUseBrandBackground = false,
  className = "",
}: BrandSlidePreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState(280);

  const canvasW = blueprint?.width ?? 1080;
  const canvasH = blueprint?.height ?? 1350;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 40) setHostWidth(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = hostWidth / canvasW;
  const scaledHeight = Math.round(canvasH * scale);

  const activeBgId = forceUseBrandBackground
    ? brand.defaultBackgroundId
    : brand.defaultBackgroundId || blueprint?.recommendedBackgroundId || "brand-primary-grid";

  const resolvedBgItem = findBrandBackground(activeBgId, brand.customBackgrounds ?? []);
  const bg = resolveBackgroundAppearance({
    background: resolvedBgItem,
    primaryColor: brand.primaryColor,
    secondaryColor: brand.secondaryColor,
    accentColor: brand.accentColor,
    fallbackColor: brand.primaryColor,
  });

  const patternStyle = buildPatternOverlayStyle(bg.pattern, !bg.isLightText);
  const textMain = bg.isLightText ? "#F8FAFC" : "#0B1C30";
  const textMuted = bg.isLightText ? "rgba(248, 250, 252, 0.8)" : "rgba(11, 28, 48, 0.72)";
  const cardBg = bg.isLightText ? "rgba(15, 23, 42, 0.42)" : "rgba(255, 255, 255, 0.86)";
  const cardBorder = bg.isLightText ? "rgba(255, 255, 255, 0.16)" : "rgba(15, 23, 42, 0.1)";

  const badge = blueprint?.previewContent.badge ?? "IDENTITAS BRAND";
  const headline =
    blueprint?.previewContent.headline ??
    `Standar Visual Resmi ${brand.name || "Organisasi Anda"}`;
  const subtitle =
    blueprint?.previewContent.subtitle ??
    (brand.tagline?.trim() ||
      "Seluruh template, slide sosial, dan motion video tersinkronisasi otomatis.");
  const bullets = blueprint?.previewContent.bullets;
  const statValue = blueprint?.previewContent.statValue;
  const statLabel = blueprint?.previewContent.statLabel;
  const cta =
    blueprint?.previewContent.cta || brand.preferredCta?.trim() || "Pelajari Selengkapnya";

  const logoSrc = brand.logoUrl || "/logo-deraly.png";
  const rightLogoSrc = !brand.hideRightHeaderLogo
    ? brand.secondaryLogoUrl || brand.taglineLogoUrl || null
    : null;

  const socialChannels = [
    brand.instagram?.trim() || brand.tiktok?.trim(),
    brand.whatsapp?.trim(),
  ].filter(Boolean);

  return (
    <div
      ref={hostRef}
      className={`relative w-full overflow-hidden select-none ${className}`}
      style={{ height: scaledHeight }}
    >
      <div
        style={{
          width: canvasW,
          height: canvasH,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          fontFamily: `"${brand.bodyFont}", Inter, system-ui, sans-serif`,
          ...bg.baseStyle,
        }}
        className="relative flex flex-col justify-between overflow-hidden p-16"
      >
        {bg.uploadedAssetId ? (
          <>
            <img
              src={`/api/assets/${bg.uploadedAssetId}/content`}
              alt=""
              crossOrigin="anonymous"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                backgroundColor: bg.overlayColor ?? "#0F172A",
                opacity: bg.overlayOpacity ?? 0.45,
              }}
            />
          </>
        ) : null}

        {patternStyle ? <div className="pointer-events-none absolute inset-0" style={patternStyle} /> : null}
        {bg.pattern === "corner-frame" ? (
          <div
            className="pointer-events-none absolute inset-7 rounded-3xl"
            style={{ border: `2px solid ${cardBorder}` }}
          />
        ) : null}

        {/* Locked Brand Header */}
        <header className="relative z-10 flex items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div
              className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-2.5"
              style={{
                backgroundColor: bg.isLightText ? "rgba(255,255,255,0.95)" : "#FFFFFF",
                boxShadow: "0 10px 24px rgba(0,0,0,0.16)",
              }}
            >
              <img src={logoSrc} alt={brand.name} className="max-h-full max-w-full object-contain" />
            </div>
            <div className="min-w-0">
              <div
                style={{
                  color: textMain,
                  fontFamily: `"${brand.headingFont}", Plus Jakarta Sans, sans-serif`,
                  fontSize: 30,
                  fontWeight: 800,
                  lineHeight: 1.15,
                }}
              >
                {brand.name || "Nama Brand"}
              </div>
              {brand.tagline ? (
                <div
                  style={{
                    color: textMuted,
                    fontSize: 21,
                    fontWeight: 600,
                    marginTop: 4,
                  }}
                >
                  {brand.tagline}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {rightLogoSrc ? (
              <div
                className="flex h-16 items-center justify-center overflow-hidden rounded-2xl px-3.5 py-2"
                style={{
                  backgroundColor: "rgba(255,255,255,0.92)",
                  border: `1.5px solid ${cardBorder}`,
                }}
              >
                <img src={rightLogoSrc} alt="" className="h-11 w-auto max-w-[140px] object-contain" />
              </div>
            ) : null}
            <div
              style={{
                backgroundColor: cardBg,
                border: `1.5px solid ${cardBorder}`,
                color: brand.accentColor,
                fontSize: 22,
                fontWeight: 800,
                padding: "10px 20px",
                borderRadius: 999,
              }}
            >
              01 / {String(blueprint?.slideCount ?? 5).padStart(2, "0")}
            </div>
          </div>
        </header>

        {/* Body Content */}
        <div className="relative z-10 my-auto flex flex-col items-start gap-7 py-8">
          <span
            style={{
              backgroundColor: brand.accentColor,
              color: "#FFFFFF",
              fontFamily: `"${brand.headingFont}", Plus Jakarta Sans, sans-serif`,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: "0.05em",
              padding: "10px 26px",
              borderRadius: 999,
            }}
          >
            {badge}
          </span>

          <h3
            style={{
              color: textMain,
              fontFamily: `"${brand.headingFont}", Plus Jakarta Sans, sans-serif`,
              fontSize: canvasH > 1150 ? 64 : 56,
              fontWeight: 800,
              lineHeight: 1.14,
              letterSpacing: "-0.02em",
            }}
          >
            {headline}
          </h3>

          <p
            style={{
              color: textMuted,
              fontSize: 30,
              fontWeight: 500,
              lineHeight: 1.44,
              maxWidth: "94%",
            }}
          >
            {subtitle}
          </p>

          {statValue ? (
            <div
              style={{
                backgroundColor: cardBg,
                border: `2px solid ${cardBorder}`,
                borderLeft: `10px solid ${brand.accentColor}`,
                borderRadius: 28,
                padding: "26px 34px",
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 28,
              }}
            >
              <span
                style={{
                  color: brand.accentColor,
                  fontFamily: `"${brand.headingFont}", Plus Jakarta Sans, sans-serif`,
                  fontSize: 72,
                  fontWeight: 900,
                  lineHeight: 1,
                }}
              >
                {statValue}
              </span>
              <span style={{ color: textMain, fontSize: 27, fontWeight: 700, lineHeight: 1.3 }}>
                {statLabel}
              </span>
            </div>
          ) : null}

          {bullets && bullets.length > 0 ? (
            <div className="flex w-full flex-col gap-3.5">
              {bullets.slice(0, 3).map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    backgroundColor: cardBg,
                    border: `1.5px solid ${cardBorder}`,
                    borderLeft: `8px solid ${brand.accentColor}`,
                    borderRadius: 22,
                    padding: "18px 26px",
                    color: textMain,
                    fontSize: 26,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 18,
                  }}
                >
                  <span
                    style={{
                      color: brand.accentColor,
                      fontWeight: 800,
                      fontSize: 24,
                    }}
                  >
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          ) : null}

          <div
            style={{
              backgroundColor: bg.isLightText ? brand.accentColor : brand.primaryColor,
              color: "#FFFFFF",
              fontFamily: `"${brand.headingFont}", Plus Jakarta Sans, sans-serif`,
              fontSize: 26,
              fontWeight: 800,
              padding: "20px 38px",
              borderRadius: 22,
              marginTop: 8,
              boxShadow: "0 14px 28px rgba(0,0,0,0.2)",
            }}
          >
            {cta}
          </div>
        </div>

        {/* Locked Brand Footer */}
        <footer
          className="relative z-10 flex items-center justify-between gap-4 pt-6"
          style={{
            borderTop: `1.5px solid ${cardBorder}`,
            color: textMuted,
            fontSize: 22,
            fontWeight: 600,
          }}
        >
          <span>{brand.website?.trim() || brand.shortName?.trim() || brand.name}</span>
          <span>
            {socialChannels.length > 0
              ? socialChannels.join("  •  ")
              : "Brand Identity Terkunci"}
          </span>
        </footer>
      </div>
    </div>
  );
}
