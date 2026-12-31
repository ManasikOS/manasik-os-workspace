import { RunList } from "./run-list";
import type { DepartureOpsRunRow } from "./types";

/** Read-only tail of `departure_ops_runs` — the same observability floor AiAgentActivity gives the WhatsApp agent, for this one. */
export function DepartureOpsActivity({ runs }: { runs: DepartureOpsRunRow[] }) {
  return <RunList description="The last 15 reviews across every departure group." emptyText="No reviews yet." runs={runs} />;
}
