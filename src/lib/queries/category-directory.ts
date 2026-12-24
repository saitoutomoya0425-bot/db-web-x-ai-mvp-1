import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { PublicCatalogUnavailableError } from "@/lib/queries/catalog";
import { parseEntityPage } from "@/lib/queries/entity-page-navigation";

export type CategoryKind = "maker" | "genre";
export type CategoryFacet = { name: string; work_count: number; popularity: number };
export type DirectoryInput = { page?: string | string[]; q?: string | string[]; sort?: string | string[] };
export type DirectoryOptions = { page: number; query: string; sort: "works" | "name" };
export const DIRECTORY_PAGE_SIZE = 60;
const BATCH_SIZE = 200;
const MAX_BATCHES = 20;

export function parseDirectoryInput(input: DirectoryInput): DirectoryOptions | null {
  const page = parseEntityPage(input.page);
  if (page === null || (input.q !== undefined && typeof input.q !== "string")) return null;
  const query = input.q?.trim() ?? "";
  if (query.length > 80) return null;
  const sort = input.sort ?? "works";
  if (sort !== "works" && sort !== "name") return null;
  return { page, query, sort };
}

export function directoryHref(kind: CategoryKind, options: DirectoryOptions) {
  const params = new URLSearchParams();
  if (options.query) params.set("q", options.query);
  if (options.sort !== "works") params.set("sort", options.sort);
  if (options.page > 1) params.set("page", String(options.page));
  return `/${kind === "maker" ? "makers" : "genres"}${params.size ? `?${params}` : ""}`;
}

// Existing RPCs aggregate published works only. Read through the final empty
// batch even if the API caps responses below BATCH_SIZE. Do not use private
// maker rows as a fallback or return partial results after an error.
export const getDirectoryFacets = cache(async (kind: CategoryKind): Promise<CategoryFacet[]> => {
  const supabase = await createClient();
  const rows: CategoryFacet[] = [];
  const names = new Set<string>();
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { data, error } = await supabase.rpc(kind === "maker" ? "get_catalog_makers" : "get_catalog_genres", {
      result_limit: BATCH_SIZE, result_offset: rows.length,
    });
    if (error || data === null) throw new PublicCatalogUnavailableError();
    if (!data.length) return rows;
    for (const item of data) {
      const count = Number(item.work_count);
      if (!item.name?.trim() || !Number.isSafeInteger(count) || count < 1 || names.has(item.name)) {
        throw new PublicCatalogUnavailableError();
      }
      names.add(item.name);
      rows.push({ name: item.name, work_count: count, popularity: Number(item.popularity) || 0 });
    }
  }
  throw new PublicCatalogUnavailableError();
});

const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase("ja");
const compareNames = (a: CategoryFacet, b: CategoryFacet) => a.name.localeCompare(b.name, "ja") || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export function selectDirectoryPage(facets: CategoryFacet[], options: DirectoryOptions) {
  const query = normalize(options.query);
  const filtered = facets.filter(item => normalize(item.name).includes(query)).sort((a, b) =>
    options.sort === "name" ? compareNames(a, b) : b.work_count - a.work_count || compareNames(a, b));
  const offset = (options.page - 1) * DIRECTORY_PAGE_SIZE;
  return {
    items: filtered.slice(offset, offset + DIRECTORY_PAGE_SIZE),
    total: filtered.length,
    totalPages: Math.max(1, Math.ceil(filtered.length / DIRECTORY_PAGE_SIZE)),
    offset,
  };
}
