export const PUBLIC_SEARCH_UNAVAILABLE_CODE = "SEARCH_TEMPORARILY_UNAVAILABLE" as const;
export const PUBLIC_SEARCH_UNAVAILABLE_MESSAGE = "一時的に検索できません。時間をおいて再度お試しください。";

export class PublicSearchUnavailableError extends Error {
  readonly code = PUBLIC_SEARCH_UNAVAILABLE_CODE;

  constructor() {
    super("Public search is temporarily unavailable");
    this.name = "PublicSearchUnavailableError";
  }
}

export function isPublicSearchUnavailableError(error: unknown): error is PublicSearchUnavailableError {
  return error instanceof PublicSearchUnavailableError;
}

export function publicSearchUnavailableResponse() {
  return Response.json(
    { error: PUBLIC_SEARCH_UNAVAILABLE_MESSAGE, code: PUBLIC_SEARCH_UNAVAILABLE_CODE },
    { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } },
  );
}

export type SearchAttempt<T> = {
  data: T[] | null;
  error: unknown | null;
};

function successfulRows<T>(attempt: SearchAttempt<T>) {
  return attempt.error === null && Array.isArray(attempt.data) ? attempt.data : null;
}

export function requireSuccessfulSearch<T>(attempt: SearchAttempt<T>) {
  const rows = successfulRows(attempt);
  if (rows === null) throw new PublicSearchUnavailableError();
  return rows;
}

export async function searchWithFallback<T>(options: {
  primary: () => Promise<SearchAttempt<T>>;
  fallback: () => Promise<SearchAttempt<T>>;
  onFailure?: (errors: { primary: unknown; fallback: unknown }) => void;
}) {
  let primary: SearchAttempt<T>;
  try {
    primary = await options.primary();
  } catch (error) {
    primary = { data: null, error };
  }
  const primaryRows = successfulRows(primary);
  if (primaryRows !== null) return primaryRows;

  let fallback: SearchAttempt<T>;
  try {
    fallback = await options.fallback();
  } catch (error) {
    fallback = { data: null, error };
  }
  const fallbackRows = successfulRows(fallback);
  if (fallbackRows !== null) return fallbackRows;

  options.onFailure?.({ primary: primary.error, fallback: fallback.error });
  throw new PublicSearchUnavailableError();
}
