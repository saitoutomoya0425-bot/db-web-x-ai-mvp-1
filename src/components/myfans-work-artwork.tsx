"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useState } from "react";
import type { MyFansThumbnail } from "@/lib/myfans/reviewed-thumbnails";

export function MyFansWorkArtwork({ thumbnail, title, detail = false }: {
  thumbnail: MyFansThumbnail | null;
  title: string;
  detail?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const available = thumbnail && failedSrc !== thumbnail.src;
  return (
    <div className={`relative grid aspect-[4/3] w-full place-items-center overflow-hidden bg-slate-950/80 ${detail ? "rounded-2xl border border-white/10 sm:rounded-3xl" : ""}`}>
      {available ? (
        <Image
          src={thumbnail.src}
          alt={`${title}のサムネイル`}
          width={thumbnail.width}
          height={thumbnail.height}
          unoptimized
          loading={detail ? "eager" : "lazy"}
          className="absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full object-contain"
          onError={() => setFailedSrc(thumbnail.src)}
        />
      ) : (
        <div className="px-3 py-5 text-center text-slate-500">
          <ImageOff aria-hidden="true" className={detail ? "mx-auto size-10" : "mx-auto size-7"} />
          <p className="mt-2 text-xs">画像未掲載</p>
        </div>
      )}
    </div>
  );
}
