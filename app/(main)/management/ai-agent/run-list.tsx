import { ToneBadge } from "@/components/ui/tone-badge";
import { UI_ROW, UI_TEXT } from "@/design-tokens";
import type { Tone } from "@/lib/ui/tone";

import { SettingsEmptyState, SettingsGroup } from "../settings/components/settings-group";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  OK: { label: "OK", tone: "success" },
  NOOP: { label: "No change", tone: "neutral" },
  TOOL_ERROR: { label: "Tool error", tone: "danger" },
  MODEL_ERROR: { label: "Model error", tone: "danger" },
  GUARDRAIL_BLOCKED: { label: "Blocked", tone: "warning" },
  REFUSAL: { label: "Declined", tone: "warning" },
  INCOMPLETE: { label: "Incomplete", tone: "warning" },
};

interface Run {
  id: string;
  status: string;
  effort: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  created_at: string;
  error: string | null;
  /** Where the run happened, when the list spans more than one place. */
  source?: string;
}

/** The latest model runs, one line each — shared by both activity logs on this screen. */
export function RunList({ description, emptyText, runs }: { description: string; emptyText: string; runs: Run[] }) {
  return (
    <SettingsGroup title="Recent activity" description={description}>
      {runs.length === 0 ? (
        <SettingsEmptyState>{emptyText}</SettingsEmptyState>
      ) : (
        <ul className="divide-y divide-border/20">
          {runs.map((run) => {
            const status = STATUS[run.status] ?? { label: run.status, tone: "neutral" as const };
            return (
              <li key={run.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <div className={`${UI_ROW.default} min-w-0 flex-1 basis-64`}>
                  <ToneBadge tone={status.tone} label={status.label} />
                  {run.source && <ToneBadge tone="neutral" label={run.source} />}
                  <span className={`${UI_TEXT.meta} truncate`} title={run.error ?? undefined}>
                    {new Date(run.created_at).toLocaleString()} · {run.effort ?? "—"} effort
                    {run.error ? ` · ${run.error}` : ""}
                  </span>
                </div>
                <span className={UI_TEXT.numberMuted}>
                  {(run.input_tokens ?? 0) + (run.output_tokens ?? 0)} tok · {run.latency_ms ?? 0} ms
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SettingsGroup>
  );
}
