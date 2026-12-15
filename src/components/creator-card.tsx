import Link from "next/link";
import { CreatorCardIdentity } from "@/components/creator-profile-hero";
import type { PublicCreator } from "@/lib/myfans/creator-directory";

export function CreatorCard({ creator }: { creator: PublicCreator }) {
  return <Link
    href={creator.href}
    data-creator-slug={creator.slug}
    className="group min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] transition hover:border-violet-400/40 hover:bg-violet-500/10"
  >
    <CreatorCardIdentity creator={creator} />
  </Link>;
}
