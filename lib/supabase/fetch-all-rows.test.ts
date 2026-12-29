import { describe, expect, it, vi } from "vitest";

import { fetchAllRows } from "./fetch-all-rows";

const table = Array.from({ length: 2500 }, (_, id) => ({ id }));

describe("fetchAllRows", () => {
  it("reads past the API row cap", async () => {
    const loadPage = vi.fn(async (from: number, to: number) => ({ data: table.slice(from, to + 1), error: null }));
    const result = await fetchAllRows(loadPage);
    expect(result.data).toEqual(table);
    expect(loadPage).toHaveBeenCalledTimes(3);
  });

  it("asks once more when the last page is exactly full", async () => {
    const loadPage = vi.fn(async (from: number, to: number) => ({ data: table.slice(0, 1000).slice(from, to + 1), error: null }));
    expect((await fetchAllRows(loadPage)).data).toHaveLength(1000);
    expect(loadPage).toHaveBeenCalledTimes(2);
  });

  it("returns the error instead of a partial list", async () => {
    const failure = { message: "timeout" };
    const result = await fetchAllRows<{ id: number }, typeof failure>(async (from, to) =>
      from === 0 ? { data: table.slice(from, to + 1), error: null } : { data: null, error: failure },
    );
    expect(result).toEqual({ data: null, error: failure });
  });
});
