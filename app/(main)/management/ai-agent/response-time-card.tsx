import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import { CHANNEL_LABEL, isAgentChannel } from "@/lib/agent/whatsapp/analytics";
import type { ResponseTimeSummary } from "@/lib/data/ai/response-time";
import { SettingsGroup } from "../settings/components/settings-group";

const RESPONDER_LABEL = { STAFF: "Your team", AI: "The assistant" } as const;

function channelName(channel: string): string {
  return isAgentChannel(channel) ? CHANNEL_LABEL[channel] : channel;
}

/** Whole minutes up to two hours, then hours and minutes — the way a person would say the wait. */
function formatWait(milliseconds: number | null): string {
  if (milliseconds === null) return "—";
  const minutes = Math.round(milliseconds / 60_000);
  if (minutes < 1) return "Under 1 min";
  if (minutes <= 120) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

export function ResponseTimeCard({ summary }: { summary: ResponseTimeSummary }) {
  const waitingTotal = summary.waitingNow.reduce((total, entry) => total + entry.count, 0);

  return (
    <SettingsGroup
      title="How fast customers get an answer"
      description={`The last ${summary.windowDays} days. The wait is counted from the first message a customer sent that nobody had answered yet, until the assistant or your team replied. Closed chats are left out.`}
    >
      {summary.groups.length === 0 ? (
        <EmptyState title="No answered messages yet" description="Once customers write in and get a reply, the waiting times will appear here." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.head}>Channel</TableHead>
              <TableHead className={UI_TABLE.head}>Answered by</TableHead>
              <TableHead className={cn(UI_TABLE.head, "text-right")}>Messages answered</TableHead>
              <TableHead className={cn(UI_TABLE.head, "text-right")}>Median wait</TableHead>
              <TableHead className={cn(UI_TABLE.head, "text-right")}>Slowest 10%</TableHead>
              <TableHead className={cn(UI_TABLE.head, "text-right")}>Answered within {summary.targetMinutes} minutes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {summary.groups.map((group) => (
              <TableRow key={`${group.channel}-${group.responder}`}>
                <TableCell className={UI_TABLE.cell}>{channelName(group.channel)}</TableCell>
                <TableCell className={UI_TABLE.cell}>{RESPONDER_LABEL[group.responder]}</TableCell>
                <TableCell className={cn(UI_TABLE.cell, "text-right")}>{group.answered}</TableCell>
                <TableCell className={cn(UI_TABLE.cell, "text-right")}>{formatWait(group.medianMs)}</TableCell>
                <TableCell className={cn(UI_TABLE.cell, "text-right")}>{formatWait(group.slowestTenthMs)}</TableCell>
                <TableCell className={cn(UI_TABLE.cell, "text-right")}>{group.withinTargetPercent === null ? "—" : `${Math.round(group.withinTargetPercent)}%`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className={UI_TEXT.body}>
        <span className="font-medium">Waiting now: </span>
        {waitingTotal === 0 ? (
          <span className="text-muted-foreground">nobody — every customer has been answered.</span>
        ) : (
          <span>{summary.waitingNow.map((entry) => `${channelName(entry.channel)} ${entry.count}`).join(" · ")}</span>
        )}
      </div>

      {summary.truncated && (
        <p className={UI_TEXT.meta}>There were too many messages to include them all, so the oldest days are left out of these figures.</p>
      )}
    </SettingsGroup>
  );
}
