/**
 * `departure_ops_jobs` queue operations — mirrors
 * `lib/data/whatsapp/whatsapp-repository.ts`'s `claimJobs`/`completeJob`/`failJob`/
 * `releaseStaleLocks` exactly, scoped to this agent's own queue table (see
 * F-DRIFT in docs/modules/departure-operations-agent-implementation-plan.md for
 * why it's a separate table rather than `agent_jobs`).
 */

import "server-only";

import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";

export type DepartureOpsJobKind = "DEPARTURE_OPS_SWEEP" | "DEPARTURE_OPS_REVIEW";
export type DepartureOpsJobStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "DEAD";

export interface DepartureOpsJobRow {
  id: string;
  agency_id: string;
  kind: DepartureOpsJobKind;
  payload: Record<string, unknown>;
  status: DepartureOpsJobStatus;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  run_after: string;
  locked_at: string | null;
  locked_by: string | null;
  created_at: string;
  updated_at: string;
}

export async function claimDepartureOpsJobs(db: Db, workerId: string, limit: number): Promise<DepartureOpsJobRow[]> {
  const { data, error } = await db.rpc("claim_departure_ops_jobs", { p_worker_id: workerId, p_limit: limit });
  if (error) throw new Error(`Failed to claim departure_ops_jobs: ${error.message}`);
  return (data ?? []) as DepartureOpsJobRow[];
}

/** Only the worker still holding the job may finish it: after a stale-lock release it can belong to another worker. */
export async function completeDepartureOpsJob(db: Db, job: Pick<DepartureOpsJobRow, "id" | "locked_by">): Promise<void> {
  const { error } = await db
    .from("departure_ops_jobs")
    .update({ status: "DONE", locked_at: null, locked_by: null })
    .eq("id", job.id)
    .eq("status", "RUNNING")
    .eq("locked_by", job.locked_by ?? "");
  if (error) throw new Error(`Failed to complete departure_ops_jobs row: ${error.message}`);
}

/** Increments attempts and moves to DEAD once max_attempts is reached; otherwise re-queues with backoff. */
export async function failDepartureOpsJob(db: Db, job: DepartureOpsJobRow, errorMessage: string): Promise<void> {
  const attempts = job.attempts + 1;
  const status: DepartureOpsJobStatus = attempts >= job.max_attempts ? "DEAD" : "QUEUED";
  const { error } = await db
    .from("departure_ops_jobs")
    .update({
      status,
      attempts,
      last_error: errorMessage.slice(0, 2000),
      locked_at: null,
      locked_by: null,
      run_after: new Date(Date.now() + 30_000 * 4 ** attempts).toISOString(),
    })
    .eq("id", job.id)
    .eq("status", "RUNNING")
    .eq("locked_by", job.locked_by ?? "");
  if (error) throw new Error(`Failed to fail departure_ops_jobs row: ${error.message}`);
}

/** Hands back jobs this worker claimed but did not reach before its time budget ran out. They never ran, so no attempt is spent. */
export async function releaseClaimedDepartureOpsJobs(db: Db, workerId: string, jobIds: string[]): Promise<void> {
  if (jobIds.length === 0) return;
  const { error } = await db
    .from("departure_ops_jobs")
    .update({ status: "QUEUED", locked_at: null, locked_by: null })
    .in("id", jobIds)
    .eq("status", "RUNNING")
    .eq("locked_by", workerId);
  if (error) throw new Error(`Failed to release claimed departure_ops_jobs: ${error.message}`);
}

/**
 * Releases jobs a crashed worker never completed, so they can be re-claimed. The lost run counts as an attempt: a review
 * that keeps killing its worker would otherwise be retried (and its model call paid for) forever.
 */
export async function releaseStaleDepartureOpsLocks(db: Db, olderThanMs = 5 * 60_000): Promise<void> {
  const { data, error } = await db
    .from("departure_ops_jobs")
    .select("id, attempts, max_attempts, locked_at")
    .eq("status", "RUNNING")
    .lt("locked_at", new Date(Date.now() - olderThanMs).toISOString());
  if (error) throw new Error(`Failed to release stale departure_ops_jobs locks: ${error.message}`);

  for (const job of (data ?? []) as Pick<DepartureOpsJobRow, "id" | "attempts" | "max_attempts" | "locked_at">[]) {
    const attempts = job.attempts + 1;
    const status: DepartureOpsJobStatus = attempts >= job.max_attempts ? "DEAD" : "QUEUED";
    const { error: releaseError } = await db
      .from("departure_ops_jobs")
      .update({
        status,
        attempts,
        last_error: "The worker running this job stopped before finishing it.",
        locked_at: null,
        locked_by: null,
      })
      .eq("id", job.id)
      .eq("status", "RUNNING")
      // Two sweeps can overlap; the claim time stops the second from releasing a job that was claimed again meanwhile.
      .eq("locked_at", job.locked_at ?? "");
    if (releaseError) throw new Error(`Failed to release stale departure_ops_jobs locks: ${releaseError.message}`);
  }
}
