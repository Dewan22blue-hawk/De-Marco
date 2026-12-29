"use client";

import dynamic from "next/dynamic";
import { Loading } from "@/components/ui/loading";

export const BrandVideoPreviewLoader = dynamic(
  () => import("./BrandVideoPreview").then((mod) => mod.BrandVideoPreview),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto flex aspect-[9/16] w-full max-w-[270px] items-center justify-center rounded-2xl bg-surface-container-low">
        <Loading />
      </div>
    ),
  }
);
