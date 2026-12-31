import { CHANNEL_LABEL } from "@/lib/agent/whatsapp/analytics";

import { RunList } from "./run-list";
import type { AgentRunRow } from "./types";

/** Read-only tail of `agent_runs` across every channel — the observability floor from §14 of the plan. */
export function AiAgentActivity({ runs }: { runs: AgentRunRow[] }) {
  return (
    <RunList
      description="The last 15 model turns across every conversation, on any channel."
      emptyText="No turns yet."
      runs={runs.map((run) => ({ ...run, source: CHANNEL_LABEL[run.channel] ?? run.channel }))}
    />
  );
}
