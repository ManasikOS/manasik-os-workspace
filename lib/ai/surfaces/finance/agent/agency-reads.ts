import type { Db } from "@/lib/data/finance/finance-repository";

/**
 * A view of the service-role client on which every read is filtered to one agency. The finance loaders rely on
 * row-level security, which the service role skips, so without this one agency's review would read every agency's money.
 * Reads only: it has no insert, update or rpc, so nothing can be written through it unfiltered.
 */
export function agencyScopedReads(db: Db, agencyId: string): Db {
  if (!agencyId) throw new Error("An agency is required to read finance records with a service client.");
  return {
    from: (table: string) => ({
      select: (...args: Parameters<ReturnType<Db["from"]>["select"]>) =>
        db.from(table).select(...args).eq("agency_id", agencyId),
    }),
  } as unknown as Db;
}
