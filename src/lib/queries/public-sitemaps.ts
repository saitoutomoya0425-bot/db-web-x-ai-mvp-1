import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMyFansPublicEnabled } from "@/lib/myfans/public-feature";
import { creatorHref, isCreatorSlug } from "@/lib/myfans/creator-directory";

const BATCH_SIZE = 1_000;
const MAX_BATCHES = 50;
const MAX_URLS = 50_000;

function addEntity(paths: Set<string>, type: string, name: string | null) {
  if (name?.trim()) paths.add(`/${type}/${encodeURIComponent(name)}`);
  if (paths.size > MAX_URLS) throw new Error("ENTITY_SITEMAP_REQUIRES_SPLITTING");
}

// Keyset batches avoid the Data API row cap and large video-id IN clauses.
// Only published parent rows are read; tag relations are embedded in that query.
export async function getPublicEntitySitemapPaths() {
  const supabase = await createClient();
  const paths = new Set<string>();
  let after: string | null = null;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    let query = supabase.from("videos")
      .select("id,actress_name,maker_name,series_name,genre,video_tags(tags(name))")
      .eq("is_published", true).order("id", { ascending: true }).limit(BATCH_SIZE);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw new Error("PUBLIC_ENTITY_SITEMAP_QUERY_FAILED");
    const rows = data ?? [];
    for (const row of rows) {
      addEntity(paths, "actress", row.actress_name);
      addEntity(paths, "maker", row.maker_name);
      addEntity(paths, "series", row.series_name);
      addEntity(paths, "genre", row.genre);
      for (const link of row.video_tags) {
        if (link.tags) addEntity(paths, "tag", link.tags.name);
      }
    }
    if (!rows.length) return [...paths].sort();
    const next = rows.at(-1)!.id;
    if (!next || (after !== null && next <= after)) throw new Error("ENTITY_SITEMAP_CURSOR_STALLED");
    after = next;
  }
  // Never cache a silently truncated sitemap if the dataset outgrows this budget.
  throw new Error("ENTITY_SITEMAP_SCAN_BUDGET_EXCEEDED");
}

export async function getPublicCreatorSitemapPaths() {
  if (!isMyFansPublicEnabled()) return [];
  const supabase = createAdminClient();
  const paths = new Set<string>(["/creators", "/creators/works"]);
  let after: string | null = null;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    let query = supabase.from("myfans_approved_publication_projection")
      .select("creator_profile_slug").order("creator_profile_slug", { ascending: true }).limit(BATCH_SIZE);
    if (after) query = query.gt("creator_profile_slug", after);
    const { data, error } = await query;
    if (error) throw new Error("PUBLIC_CREATOR_SITEMAP_QUERY_FAILED");
    const rows = data ?? [];
    for (const row of rows) {
      if (!isCreatorSlug(row.creator_profile_slug)) throw new Error("PUBLIC_CREATOR_SITEMAP_ROW_INVALID");
      paths.add(creatorHref(row.creator_profile_slug));
    }
    if (paths.size > MAX_URLS) throw new Error("CREATOR_SITEMAP_REQUIRES_SPLITTING");
    if (!rows.length) return [...paths].sort();
    // We already included this creator; skip their remaining works, not other creators.
    const next = rows.at(-1)!.creator_profile_slug;
    if (!next || next === after) throw new Error("CREATOR_SITEMAP_CURSOR_STALLED");
    after = next;
  }
  throw new Error("CREATOR_SITEMAP_SCAN_BUDGET_EXCEEDED");
}
