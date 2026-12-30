import "server-only";

import type { SeatHoldSweepStatus } from "@/app/(main)/departure-groups/types";
import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";

/** Records one finished sweep. A failed write is logged: the holds are already released. */
export async function recordSeatHoldSweep(
  client: Db,
  sweep: { releasedBookings: number; releasedSeats: number; failedGroupIds: string[] },
): Promise<void> {
  try {
    const { error } = await client.from("seat_hold_sweep_runs").insert({
      released_bookings: sweep.releasedBookings,
      released_seats: sweep.releasedSeats,
      failed_group_ids: sweep.failedGroupIds,
    });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error(`Failed to record the seat hold sweep: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The latest sweep that did not fail for this group. Takes a service-role client: the run log spans agencies. */
export async function getSeatHoldSweepStatus(privileged: Db, groupId: string): Promise<SeatHoldSweepStatus> {
  const { data } = await privileged
    .from("seat_hold_sweep_runs")
    .select("finished_at")
    .not("failed_group_ids", "cs", `{${groupId}}`)
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { lastSuccessAt: (data as { finished_at: string } | null)?.finished_at ?? null };
}
