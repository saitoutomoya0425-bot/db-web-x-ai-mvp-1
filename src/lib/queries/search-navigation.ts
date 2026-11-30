import type { SearchSort } from "@/lib/queries/public-works";

export function searchHref(options: {
  q: string;
  sort: SearchSort;
  actress: string;
  maker: string;
  series: string;
  cursor?: string | null;
}) {
  const query = new URLSearchParams();
  if (options.q) query.set("q", options.q);
  if (options.sort !== "popular") query.set("sort", options.sort);
  if (options.actress) query.set("actress", options.actress);
  if (options.maker) query.set("maker", options.maker);
  if (options.series) query.set("series", options.series);
  if (options.cursor) query.set("cursor", options.cursor);
  return `/search?${query.toString()}`;
}
