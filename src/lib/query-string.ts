/**
 * Reduces a Next.js `searchParams` object back to a query string, so a page's
 * current filters (date range, account, category) can be forwarded to its
 * "download filtered CSV" link without re-listing every param by name.
 */
export function searchQueryFrom(
  params: Record<string, string | string[] | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value) search.set(key, value);
  }
  return search.toString();
}
