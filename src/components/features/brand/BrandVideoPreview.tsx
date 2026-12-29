"use client";

import React, { useMemo } from "react";
import { Player } from "@remotion/player";
import { VideoRuntimeContext } from "@/components/features/video/remotion/asset-context";
import { MotionVideoComposition } from "@/components/features/video/remotion/MotionVideoComposition";
import { createDeralyDemoDocument } from "@/lib/video/brand-adapter";
import { compileVideoTimeline } from "@/lib/video/core/compiler";
import type { BrandPreviewIdentity } from "./BrandSlidePreview";

export function BrandVideoPreview({ brand }: { brand: BrandPreviewIdentity }) {
  const demoDoc = useMemo(() => {
    const doc = createDeralyDemoDocument({
      brandKit: {
        name: brand.name,
        short_name: brand.shortName,
        tagline: brand.tagline,
        preferred_cta: brand.preferredCta,
        default_background_id: brand.defaultBackgroundId,
        brand_colors: [
          { role: "primary", hex_code: brand.primaryColor },
          { role: "secondary", hex_code: brand.secondaryColor },
          { role: "accent", hex_code: brand.accentColor },
        ],
        brand_fonts: [
          { role: "heading", font_family: brand.headingFont },
          { role: "body", font_family: brand.bodyFont },
        ],
      },
      width: 1080,
      height: 1920,
    });
    return doc;
  }, [brand]);

  const timeline = useMemo(() => compileVideoTimeline(demoDoc), [demoDoc]);

  const runtimeValue = useMemo(
    () => ({
      brand: {
        enabled: true,
        name: brand.name || "Deraly",
        shortName: brand.shortName || "Deraly",
        tagline: brand.tagline || "Marketing Communication OS",
        primaryColor: brand.primaryColor,
        secondaryColor: brand.secondaryColor,
        accentColor: brand.accentColor,
        website: brand.website || "",
        contact: [brand.instagram, brand.whatsapp].filter(Boolean).join("  •  "),
        logoUrl: brand.logoUrl || "/logo-deraly.png",
      },
    }),
    [brand]
  );

  return (
    <div className="mx-auto aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-2xl bg-slate-950 shadow-xl ring-1 ring-outline-variant/30">
      <VideoRuntimeContext.Provider value={runtimeValue}>
        <Player
          component={MotionVideoComposition}
          inputProps={{ document: demoDoc }}
          durationInFrames={timeline.totalFrames}
          compositionWidth={1080}
          compositionHeight={1920}
          fps={30}
          initialFrame={30}
          controls
          style={{ width: "100%", height: "100%" }}
        />
      </VideoRuntimeContext.Provider>
    </div>
  );
}
