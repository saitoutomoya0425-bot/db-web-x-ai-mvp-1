import { SourceAwarePublicWorkCard } from "@/components/source-aware-public-work-card";
import type { SourceAwarePublicWork } from "@/lib/public-catalog/source-aware";

export function SourceAwareWorkGrid({ works, className = "" }: { works: readonly SourceAwarePublicWork[]; className?: string }) {
  if (!works.length) return null;
  const layout = works.every(work => work.source === "myfans")
    ? "grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
    : "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";
  return (
    <div className={`grid ${layout} ${className}`}>
      {works.map((work) => <SourceAwarePublicWorkCard key={work.stableIdentity} work={work} />)}
    </div>
  );
}
