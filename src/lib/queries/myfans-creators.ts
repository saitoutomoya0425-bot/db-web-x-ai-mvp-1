import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMyFansPublicEnabled } from "@/lib/myfans/public-feature";
import { cleanCreatorQuery, creatorDirectoryPage, isCreatorSlug } from "@/lib/myfans/creator-directory";
import { isMyFansPublicPostId, toMyFansPublicWorks } from "@/lib/myfans/public-ui";
import type { MyFansApprovedPublicationProjection } from "@/types/database";

// Both creator identity and works come only from the approved public view.
// Never read the raw creator/post tables to fill an empty public page.
const PROJECTION = "myfans_approved_publication_projection" as const;
const DIRECTORY_SCAN_LIMIT = 1000;
const CREATOR_FIELDS = "creator_profile_slug,creator_display_name" as const;

function directoryRows(rows: Pick<MyFansApprovedPublicationProjection, "creator_profile_slug" | "creator_display_name">[]) {
  return rows.map(row => {
    if (!isCreatorSlug(row.creator_profile_slug) || !row.creator_display_name?.trim()) throw new Error("MYFANS_CREATOR_ROW_INVALID");
    return { creatorProfileSlug: row.creator_profile_slug, creatorName: row.creator_display_name.trim() };
  });
}

function validatedWorks(rows: MyFansApprovedPublicationProjection[]) {
  const works = toMyFansPublicWorks(rows);
  if (works.length !== rows.length) throw new Error("MYFANS_PROJECTION_ROW_INVALID");
  return works;
}

export async function getPublicCreators(options: { q?: string; after?: string; limit?: number } = {}) {
  if (!isMyFansPublicEnabled()) return { creators: [], nextAfter: null };
  const limit = Math.min(Math.max(options.limit ?? 24, 1), 24);
  const q = cleanCreatorQuery(options.q);
  let query = createAdminClient().from(PROJECTION).select(CREATOR_FIELDS)
    .order("creator_profile_slug", { ascending: true }).order("external_post_id", { ascending: true });
  if (options.after) {
    if (!isCreatorSlug(options.after)) throw new Error("INVALID_CREATOR_CURSOR");
    query = query.gt("creator_profile_slug", options.after);
  }
  if (q) query = query.ilike("creator_display_name", `%${q}%`);
  const { data, error } = await query.limit(DIRECTORY_SCAN_LIMIT);
  if (error) throw new Error("PUBLIC_CREATORS_QUERY_FAILED");
  const rows = data ?? [];
  return creatorDirectoryPage(directoryRows(rows), limit, rows.length === DIRECTORY_SCAN_LIMIT);
}

export const getPublicCreator = cache(async (slug: string) => {
  if (!isMyFansPublicEnabled() || !isCreatorSlug(slug)) return null;
  const { data, error } = await createAdminClient().from(PROJECTION).select(CREATOR_FIELDS)
    .eq("creator_profile_slug", slug).order("external_post_id", { ascending: true }).limit(1);
  if (error) throw new Error("PUBLIC_CREATOR_QUERY_FAILED");
  return creatorDirectoryPage(directoryRows(data ?? []), 1, false).creators[0] ?? null;
});

export async function getPublicCreatorWorks(slug: string, after?: string) {
  if (!isMyFansPublicEnabled() || !isCreatorSlug(slug)) return { works: [], nextAfter: null };
  let query = createAdminClient().from(PROJECTION).select("*").eq("creator_profile_slug", slug)
    .order("external_post_id", { ascending: true });
  if (after) {
    if (!isMyFansPublicPostId(after)) throw new Error("INVALID_CREATOR_WORK_CURSOR");
    query = query.gt("external_post_id", after.toLowerCase());
  }
  const { data, error } = await query.limit(25);
  if (error) throw new Error("PUBLIC_CREATOR_WORKS_QUERY_FAILED");
  const all = validatedWorks(data ?? []);
  const works = all.slice(0, 24);
  return { works, nextAfter: all.length > 24 ? works.at(-1)!.externalPostId : null };
}
