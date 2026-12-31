"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Card } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import {
  CHANNEL_LABEL,
  type AgentActivitySummary,
  type AgentChannelSummary,
  type AgentToolReliability,
} from "@/lib/agent/whatsapp/analytics";
import { TONE_CLASS, type Tone } from "@/lib/ui/tone";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { Bot, CalendarClock, Coins, MessageSquare, Repeat, Timer, UserPlus } from "lucide-react";
import { UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { SettingsGroup } from "../settings/components/settings-group";

const REPLIES_CHART_CONFIG = {
  replies: { label: "Replies", color: "var(--primary)" },
} satisfies ChartConfig;

const COST_CHART_CONFIG = {
  costUsd: { label: "Cost (USD)", color: "var(--primary)" },
} satisfies ChartConfig;

const REPLY_OUTCOME_LABELS: Record<string, string> = {
  OK: "Replied normally",
  GUARDRAIL_BLOCKED: "Stopped by a safety check",
  REFUSAL: "Declined by the model",
  TOOL_ERROR: "A tool failed",
  MODEL_ERROR: "Model error",
};

const TOOL_LABELS: Record<string, string> = {
  get_upcoming_departures: "Look up upcoming departures",
  search_departures: "Search departures",
  get_departure_details: "Read departure details",
  check_departure_availability: "Check seat availability",
  find_or_create_lead: "Save an enquiry as a lead",
  update_lead: "Update lead details",
  add_lead_note: "Add a note to a lead",
  start_booking: "Start a booking",
  record_traveller: "Record traveller details",
  review_booking: "Summarise a booking for review",
  confirm_and_hold_booking: "Hold seats for a customer",
  get_booking_status: "Check booking status",
  search_knowledge_base: "Look up a policy or guide",
  transfer_to_staff: "Pass the chat to a person",
};

function formatUsd(value: number): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 1 ? 4 : 2,
  }).format(value);
}

function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null) return "—";
  return milliseconds >= 1000
    ? `${(milliseconds / 1000).toFixed(1)} s`
    : `${Math.round(milliseconds)} ms`;
}

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)}%`;
}

/**
 * Meta requires an automated Messenger or Instagram account to answer within 30 seconds; WhatsApp has no such
 * rule, so its cell says so instead of showing a figure that would read as a pass or a fail.
 */
function responseLimitCell(row: AgentChannelSummary) {
  if (row.channel === "WHATSAPP")
    return <span className="text-muted-foreground">Not required</span>;
  if (row.overResponseLimitPercent === null)
    return <span className="text-muted-foreground">—</span>;
  const tone: Tone =
    row.overResponseLimitPercent === 0
      ? "success"
      : row.overResponseLimitPercent >= 5
        ? "danger"
        : "warning";
  return (
    <ToneBadge
      tone={tone}
      label={
        row.overResponseLimitPercent === 0
          ? "None over 30 s"
          : `${Math.round(row.overResponseLimitPercent)}% over 30 s`
      }
    />
  );
}

/** The three channels side by side — always across every channel, so it stays a comparison whichever one is filtered above. */
function AiAgentChannelBreakdown({ rows }: { rows: AgentChannelSummary[] }) {
  return (
    <SettingsGroup
      title="How each channel is doing"
      description="The same assistant, measured on each channel. Messenger and Instagram must answer within 30 seconds to keep Meta's automated-assistant status; this counts the assistant's own thinking time, so allow a little more for delivery."
    >
      <Table>
        <TableHeader>
          <TableRow className={UI_TABLE.headerRow}>
            <TableHead className={UI_TABLE.head}>Channel</TableHead>
            <TableHead className={cn(UI_TABLE.head, "text-right")}>Conversations</TableHead>
            <TableHead className={cn(UI_TABLE.head, "text-right")}>Replies</TableHead>
            <TableHead className={cn(UI_TABLE.head, "text-right")}>
              Handled without a person
            </TableHead>
            <TableHead className={cn(UI_TABLE.head, "text-right")}>Typical reply time</TableHead>
            <TableHead className={cn(UI_TABLE.head, "text-right")}>Slowest 1 in 20</TableHead>
            <TableHead className={UI_TABLE.head}>Meta&apos;s 30-second rule</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={UI_TABLE.body}>
          {rows.map((row) => (
            <TableRow key={row.channel}>
              <TableCell className={cn(UI_TABLE.cell, "font-medium")}>
                {CHANNEL_LABEL[row.channel]}
              </TableCell>
              <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                {row.conversationCount}
              </TableCell>
              <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                {row.replyCount}
              </TableCell>
              <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                {formatPercent(row.handledWithoutPersonPercent)}
              </TableCell>
              <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                {formatDuration(row.typicalLatencyMs)}
              </TableCell>
              <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                {formatDuration(row.slowestTwentiethLatencyMs)}
              </TableCell>
              <TableCell className={UI_TABLE.cell}>{responseLimitCell(row)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SettingsGroup>
  );
}

function toolFailureTone(tool: AgentToolReliability): Tone {
  if (tool.failures === 0) return "success";
  return tool.failurePercent >= 25 ? "danger" : "warning";
}

function AiAgentDailyBarChart({
  title,
  data,
  dataKey,
  config,
  valueFormatter,
}: {
  title: string;
  data: AgentActivitySummary["daily"];
  dataKey: "replies" | "costUsd";
  config: ChartConfig;
  valueFormatter?: (value: number) => string;
}) {
  return (
    <SettingsGroup title={title}>
      <ChartContainer config={config} className="h-48 w-full">
        <BarChart data={data}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickFormatter={(day: string) => day.slice(5)}
            fontSize={11}
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={11}
            width={40}
            allowDecimals={false}
            tickFormatter={valueFormatter}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={
                  valueFormatter
                    ? (value) => valueFormatter(Number(value))
                    : undefined
                }
              />
            }
          />
          <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={4} />
        </BarChart>
      </ChartContainer>
    </SettingsGroup>
  );
}

/** Read-only "Assistant performance" figures for Manasik Copilot — see TASK-002. */
export function AiAgentAnalyticsSummary({
  summary,
}: {
  summary: AgentActivitySummary;
}) {
  const scope = summary.channel ? CHANNEL_LABEL[summary.channel] : null;
  if (summary.replyCount === 0) {
    return (
      <div className={UI_STACK.card}>
        {summary.byChannel.length > 0 && (
          <AiAgentChannelBreakdown rows={summary.byChannel} />
        )}
        <Card className="p-4">
          <EmptyState
            title={
              scope
                ? `The assistant hasn't replied on ${scope} in the last 30 days`
                : "The assistant hasn't replied to anyone in the last 30 days"
            }
            description={
              scope
                ? `Once it answers a conversation on ${scope}, its reply speed, running cost and tool reliability will show up here. Check that ${scope} is connected and its assistant switch is on under Settings → Integrations, and that the assistant is switched on above.`
                : "Once it answers a conversation, its reply speed, running cost and tool reliability will show up here. Check that the assistant is switched on above and that a channel is connected under Settings → Integrations."
            }
          />
        </Card>
      </div>
    );
  }

  const outcomes = Object.entries(summary.statusCounts).sort(
    (a, b) => b[1] - a[1],
  );

  return (
    <div className={UI_STACK.card}>
      {summary.truncated && (
        <div role="status" className={cn(UI_PANEL.note, TONE_CLASS.warning)}>
          This period has more activity than can be shown at once, so the figures below are a lower estimate.
        </div>
      )}
      {summary.unpricedRunCount > 0 && (
        <div role="status" className={cn(UI_PANEL.note, TONE_CLASS.warning)}>
          <span>
            {summary.unpricedRunCount} {summary.unpricedRunCount === 1 ? "reply was" : "replies were"} made with a model that has no price on file (
            {summary.unpricedModels.join(", ")}), so the cost below is missing {summary.unpricedRunCount === 1 ? "it" : "them"}.
          </span>
        </div>
      )}

      {summary.byChannel.length > 0 && (
        <AiAgentChannelBreakdown rows={summary.byChannel} />
      )}

      <KpiRow className="lg:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<MessageSquare className={UI_ICON.mdMuted} />}
          title="Conversations"
          value={String(summary.conversationCount)}
          desc={`${summary.replyCount} ${summary.replyCount === 1 ? "reply" : "replies"} sent by the assistant`}
        />
        <KpiCard
          icon={<Bot className={UI_ICON.mdMuted} />}
          title="Handled without a person"
          value={formatPercent(summary.handledWithoutPersonPercent)}
          desc={`${summary.handledWithoutPersonCount} of ${summary.conversationCount} conversations. ${summary.passedToPersonCount} ${summary.passedToPersonCount === 1 ? "is" : "are"} with a person now`}
        />
        <KpiCard
          icon={<Timer className={UI_ICON.mdMuted} />}
          title="Typical reply time"
          value={formatDuration(summary.typicalLatencyMs)}
          desc={`Slowest 1 in 20 replies took ${formatDuration(summary.slowestTwentiethLatencyMs)}`}
        />
        <KpiCard
          icon={<Coins className={UI_ICON.mdMuted} />}
          title="Assistant cost"
          value={formatUsd(summary.costUsd)}
          desc="AI usage only. WhatsApp fees are on the Billing screen; Messenger and Instagram messages are free"
        />
      </KpiRow>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AiAgentDailyBarChart
          title="Replies per day"
          data={summary.daily}
          dataKey="replies"
          config={REPLIES_CHART_CONFIG}
        />
        <AiAgentDailyBarChart
          title="Assistant cost per day"
          data={summary.daily}
          dataKey="costUsd"
          config={COST_CHART_CONFIG}
          valueFormatter={formatUsd}
        />
      </div>

      <KpiRow columns={3}>
        <KpiCard
          icon={<Repeat className={UI_ICON.mdMuted} />}
          title="Prompt reuse"
          value={formatPercent(summary.cacheReusePercent)}
          desc="Higher is cheaper and faster. Near 0% means something is changing the assistant's instructions on every reply"
        />
        <KpiCard
          icon={<UserPlus className={UI_ICON.mdMuted} />}
          title="Enquiries saved as leads"
          value={String(summary.leadsCaptured)}
          desc={
            scope
              ? `New leads from ${scope} in this period`
              : "New leads from WhatsApp, Messenger and Instagram in this period"
          }
        />
        <KpiCard
          icon={<CalendarClock className={UI_ICON.mdMuted} />}
          title="Bookings held for customers"
          value={String(summary.bookingsHeld)}
          desc="Seats the assistant held after the customer confirmed"
        />
      </KpiRow>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="min-w-0 xl:col-span-2">
        <SettingsGroup
          title="How reliable each tool is"
          description="Tools are how the assistant looks things up and saves things. A tool that often fails is the first place to look when replies feel wrong. This covers every channel."
        >
          {summary.tools.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              The assistant hasn&apos;t used any tools yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className={UI_TABLE.headerRow}>
                  <TableHead className={UI_TABLE.head}>Tool</TableHead>
                  <TableHead className={cn(UI_TABLE.head, "text-right")}>Times used</TableHead>
                  <TableHead className={cn(UI_TABLE.head, "text-right")}>Failed</TableHead>
                  <TableHead className={UI_TABLE.head}>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={UI_TABLE.body}>
                {summary.tools.map((tool) => (
                  <TableRow key={tool.toolName}>
                    <TableCell className={UI_TABLE.cell}>
                      <p className={UI_TEXT.body}>
                        {TOOL_LABELS[tool.toolName] ?? tool.toolName}
                      </p>
                      <p className={UI_TEXT.caption}>
                        {tool.toolName}
                      </p>
                    </TableCell>
                    <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                      {tool.calls}
                    </TableCell>
                    <TableCell className={cn(UI_TABLE.cell, "text-right tabular-nums")}>
                      {tool.failures}
                    </TableCell>
                    <TableCell className={UI_TABLE.cell}>
                      <ToneBadge
                        tone={toolFailureTone(tool)}
                        label={
                          tool.failures === 0
                            ? "No failures"
                            : `${Math.round(tool.failurePercent)}% failed`
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SettingsGroup>
        </div>

        <SettingsGroup title="How replies ended">
          <dl className="divide-y divide-border/20">
            {outcomes.map(([status, count]) => (
              <div key={status} className={cn(UI_ROW.split, "py-2")}>
                <dt className={UI_TEXT.body}>{REPLY_OUTCOME_LABELS[status] ?? status}</dt>
                <dd className={UI_TEXT.figure}>{count}</dd>
              </div>
            ))}
          </dl>
        </SettingsGroup>
      </div>
    </div>
  );
}
