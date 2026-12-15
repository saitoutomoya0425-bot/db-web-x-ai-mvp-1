import Image from "next/image";
import type { PublicCreator } from "@/lib/myfans/creator-directory";

function CreatorAvatar({ creator, detail = false }: { creator: PublicCreator; detail?: boolean }) {
  const image = creator.images?.avatar;
  const sizeClass = detail
    ? "size-20 rounded-3xl sm:size-28"
    : "size-16 rounded-2xl";

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden border-4 border-slate-950 bg-violet-500/20 font-bold text-violet-100 shadow-xl ${sizeClass} ${detail ? "text-4xl" : "text-2xl"}`}
      data-creator-avatar={image?.src ?? "fallback"}
    >
      {image ? (
        <Image
          src={image.src}
          alt={`${creator.name}のプロフィール画像`}
          fill
          sizes={detail ? "(min-width: 640px) 112px, 80px" : "64px"}
          unoptimized
          className="object-cover"
        />
      ) : (
        <span aria-hidden="true">{Array.from(creator.name)[0]}</span>
      )}
    </span>
  );
}
export function CreatorCardIdentity({ creator }: { creator: PublicCreator }) {
  const cover = creator.images?.cover;
  return (
    <>
      <div
        className="relative h-28 overflow-hidden bg-gradient-to-br from-violet-950 to-slate-950"
        data-creator-cover={cover?.src ?? "fallback"}
      >
        {cover ? (
          <Image
            src={cover.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            unoptimized
            className="object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(167,139,250,0.28),transparent_55%)]" />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/15 to-transparent" />
      </div>
      <div className="relative -mt-7 flex min-w-0 gap-4 px-5 pb-5">
        <CreatorAvatar creator={creator} />
        <div className="min-w-0 pt-8">
          <p className="text-xs font-semibold text-violet-300">{creator.source}</p>
          <h2 className="mt-1 break-words text-base font-bold leading-6 text-slate-100">{creator.name}</h2>
          <p className="mt-2 text-sm text-slate-400 group-hover:text-violet-200">公開作品を見る</p>
        </div>
      </div>
    </>
  );
}

export function CreatorProfileHero({ creator }: { creator: PublicCreator }) {
  const cover = creator.images?.cover;
  return (
    <section
      className="mt-6 overflow-hidden rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-950/60 to-slate-950 sm:mt-8"
      data-creator-slug={creator.slug}
    >
      <div
        className="relative h-36 bg-gradient-to-br from-violet-950 to-slate-950 sm:h-56"
        data-creator-cover={cover?.src ?? "fallback"}
      >
        {cover ? (
          <Image
            src={cover.src}
            alt={`${creator.name}のカバー画像`}
            fill
            sizes="(min-width: 1152px) 1152px, 100vw"
            priority
            unoptimized
            className="object-cover"
          />
        ) : (
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(167,139,250,0.3),transparent_55%)]" />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/10 to-transparent" />
      </div>
      <div className="relative -mt-10 flex items-end gap-4 px-4 pb-6 sm:-mt-14 sm:gap-6 sm:px-9 sm:pb-9">
        <CreatorAvatar creator={creator} detail />
        <div className="min-w-0 pb-1 sm:pb-2">
          <p className="text-sm font-semibold text-violet-300">MyFans · 個人クリエイター</p>
          <h1 className="mt-2 break-words text-2xl font-black sm:text-4xl">{creator.name}</h1>
          <p className="mt-2 text-sm text-slate-300 sm:mt-3 sm:text-base">公開作品の一覧</p>
        </div>
      </div>
    </section>
  );
}
