export const ENTITY_PAGE_SIZE = 96;
export const MAX_ENTITY_PAGE = 10_000;
export type EntitySearchParams = { page?: string | string[]; q?: string | string[]; sort?: string | string[] };

export function parseEntityPage(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d{0,4}$/.test(value)) return null;
  const page = Number(value);
  return page <= MAX_ENTITY_PAGE ? page : null;
}

export function entityPageHref(path: string, page: number, options: { query?: string; sort?: string } = {}) {
  const params = new URLSearchParams();
  if (options.query) params.set("q", options.query);
  if (options.sort && options.sort !== "popular") params.set("sort", options.sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function decodeEntityName(value: string) {
  try { return decodeURIComponent(value).trim(); } catch { return value.trim(); }
}
