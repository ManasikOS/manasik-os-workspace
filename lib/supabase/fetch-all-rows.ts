/** The most rows the API returns for one request (`max_rows` in supabase/config.toml). A larger page would be cut short silently. */
const PAGE_SIZE = 1000;

interface PageResult<Row, PageError> {
  data: Row[] | null;
  error: PageError | null;
}

/**
 * Reads every row of a query, one page at a time. Without this, a list or a total quietly stops at the API's row cap.
 *
 * `loadPage` must build a fresh query on each call and order it by a unique column (usually `id`, last), because rows that tie in the order can
 * otherwise be skipped or repeated between pages. The first error is returned as is, never a partial list.
 */
export async function fetchAllRows<Row, PageError>(
  loadPage: (from: number, to: number) => PromiseLike<PageResult<Row, PageError>>,
): Promise<{ data: Row[]; error: null } | { data: null; error: PageError }> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await loadPage(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null };
  }
}
