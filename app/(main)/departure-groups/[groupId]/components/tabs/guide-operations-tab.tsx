"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import SectionHeading from "@/components/shared/section-heading";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import {
  CheckCircle2,
  Download,
  Loader2,
  Phone,
  Plus,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import React, { useState, useTransition } from "react";

import { cn } from "@/lib/utils";

import { updateGroupTaskStatusAction } from "../../../actions";
import {
  EmptyState,
  PersonChip,
  TaskStatusBadge,
} from "../../../components/status-badges";
import { downloadTextFile, timestampedFilename, toCsv } from "../../../csv";
import type {
  DepartureGroupFlight,
  DepartureGroupListItem,
  DepartureGroupReadinessItem,
  DepartureGroupTask,
  DepartureGroupTransport,
} from "../../../types";
import { formatDate, formatDateTime, formatTime } from "../../../utils";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_ICON, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

const loadCreateTaskDialog = () =>
  import("../create-task-dialog");
const CreateTaskDialog = lazyDialog(loadCreateTaskDialog);

interface GuideOperationsTabProps {
  group: DepartureGroupListItem;
  onEditAssignment?: () => void;
  tasks: DepartureGroupTask[];
  flights: DepartureGroupFlight[];
  transports: DepartureGroupTransport[];
  /** Requirements a new task can be linked to. */
  readinessItems: DepartureGroupReadinessItem[];
  role: StaffRole;
}

const TASK_CATEGORY_LABELS: Record<string, string> = {
  OPERATIONS: "Operations",
  VISA: "Visa",
  FINANCE: "Finance",
  GUIDE: "Guide",
  MARKETING: "Marketing",
  OTHER: "Other",
};

/** A team role. Filled, it names the person; empty, it offers the way to fill it. */
function Assignment({
  label,
  name,
  action,
}: {
  label: string;
  name: string | null;
  action?: React.ReactNode;
}) {
  return (
    <div className={`${UI_STACK.field} items-start`}>
      <span className={UI_TEXT.caption}>{label}</span>
      {name ? (
        <PersonChip name={name} />
      ) : (
        (action ?? <span className={UI_TEXT.bodyMuted}>—</span>)
      )}
    </div>
  );
}

/** Quiet until pointed at, so a group with nothing set up is not a wall of buttons. */
const SLOT_CLASS =
  "inline-flex min-h-6 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground transition-colors hover:text-primary focus-visible:text-primary";

function AddSlot({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={SLOT_CLASS} onClick={onClick}>
      <Plus className={UI_ICON.sm} /> {label}
    </button>
  );
}

/** Airline check-in for an international departure opens three hours ahead. */
const CHECK_IN_LEAD_MS = 3 * 60 * 60 * 1000;

const GuideOperationsTab = ({
  group,
  onEditAssignment,
  tasks,
  flights,
  transports,
  readinessItems,
  role,
}: GuideOperationsTabProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const outbound = flights.find((flight) => flight.direction === "OUTBOUND");
  const firstTransport = transports.find(
    (transport) => transport.pickupAt !== null,
  );

  const checkInAt = outbound?.departureAt
    ? new Date(
        Date.parse(outbound.departureAt) - CHECK_IN_LEAD_MS,
      ).toISOString()
    : null;
  // A pickup after the flight has left is a transfer abroad, not the assembly.
  const assemblyAt =
    firstTransport?.pickupAt &&
    (!outbound?.departureAt ||
      Date.parse(firstTransport.pickupAt) < Date.parse(outbound.departureAt))
      ? firstTransport.pickupAt
      : null;
  const meetingPoint =
    (assemblyAt && firstTransport?.pickupLocation) || "Airport departure hall";
  const emergencyContact =
    group.localCoordinatorPhone ?? group.emergencyPhone ?? null;

  const timeline = [
    { label: "Assembly", at: assemblyAt, note: meetingPoint },
    { label: "Check-in opens", at: checkInAt, note: null },
    {
      label: "Flight departure",
      at: outbound?.departureAt ?? null,
      note: null,
    },
  ]
    .filter((step): step is typeof step & { at: string } => step.at !== null)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const assigned = [
    group.primaryGuideName,
    group.backupGuideName,
    group.operationsOwnerName,
    group.visaOwnerName,
    group.financeOwnerName,
    group.localCoordinatorName,
  ].filter(Boolean).length;

  const addSlot = (label: string) =>
    onEditAssignment && <AddSlot label={label} onClick={onEditAssignment} />;

  const hasChannels =
    group.guideWhatsappLink ||
    group.pilgrimBroadcastLink ||
    group.emergencyPhone;

  const setTaskStatus = (task: DepartureGroupTask, complete: boolean) => {
    setBusyTaskId(task.id);
    startTransition(async () => {
      const result = await updateGroupTaskStatusAction({
        id: task.id,
        departureGroupId: group.id,
        status: complete ? "COMPLETE" : "OPEN",
      });
      setBusyTaskId(null);

      if (!result.ok) {
        toast.add({
          title: say("Could not update task"),
          description: result.error,
        });
        return;
      }
      toast.add({
        title: complete ? say("Task completed") : say("Task reopened"),
        description: result.title,
      });
    });
  };

  /**
   * The run sheet as a file the guide can carry. `window.print()` would print
   * the whole application chrome, so the sheet is exported as its own document
   * instead — it has to survive being read on a phone at 3am in a hotel lobby.
   */
  const exportRunSheet = () => {
    const rows: string[][] = [
      ["Day-of-departure run sheet"],
      ["Group", `${group.groupName} (${group.groupCode})`],
      ["Departure", formatDate(group.departureDate, locale)],
      ["Meeting point", meetingPoint],
      [
        "Assembly time",
        assemblyAt ? formatDateTime(assemblyAt, locale) : "To be confirmed",
      ],
      [
        "Check-in opens",
        checkInAt ? formatDateTime(checkInAt, locale) : "To be confirmed",
      ],
      [
        "Flight departure",
        outbound ? formatDateTime(outbound.departureAt, locale) : "Not scheduled",
      ],
      ["Guide", group.primaryGuideName ?? "Unassigned"],
      ["Backup guide", group.backupGuideName ?? "None"],
      ["Operations owner", group.operationsOwnerName ?? "Unassigned"],
      ["Local coordinator", group.localCoordinatorName ?? "Not appointed"],
      ["Emergency contact", emergencyContact ?? "—"],
      ["Transport pickup", firstTransport?.routeLabel ?? "Not scheduled"],
      ["Pilgrims booked", td("ofCapacity", { booked: group.bookedSeats, capacity: group.capacity })],
      [],
      ["Open tasks", "Owner", "Due", "Status"],
      ...tasks
        .filter((task) => task.status !== "COMPLETE")
        .map((task) => [
          task.title,
          task.ownerName,
          formatDate(task.dueAt, locale),
          task.status,
        ]),
    ];

    downloadTextFile(
      timestampedFilename(`${group.groupCode}-run-sheet`),
      toCsv(rows),
    );
    toast.add({
      title: say("Run sheet exported"),
      description: td("runSheetDownloaded", { code: group.groupCode }),
    });
  };

  return (
    <div className={UI_STACK.page}>
      <MountWhenOpened open={createTaskOpen}>
        <CreateTaskDialog
          group={group}
          readinessItems={readinessItems}
          open={createTaskOpen}
          onClose={() => setCreateTaskOpen(false)}
        />
      </MountWhenOpened>

      {/* Who and how: one card, split by a single rule. */}
      <Card className="grid gap-0 lg:grid-cols-2 lg:divide-x lg:divide-border">
        <section className={`${UI_STACK.card} pb-6 lg:pr-6 lg:pb-0`}>
          <SectionHeading
            title={say("Assignments")}
            act={
              <div className="flex items-center gap-3">
                <span className={UI_TEXT.numberMuted}>
                  {assigned}{say("/6 assigned")}
                </span>
                {onEditAssignment && assigned > 0 && (
                  <Button variant="ghost" size="sm" onClick={onEditAssignment}>
                    {say("Edit")}
                  </Button>
                )}
              </div>
            }
          />
          <div className="grid grid-cols-2 gap-4">
            <Assignment
              label={say("Primary guide")}
              name={group.primaryGuideName}
              action={addSlot("Assign guide")}
            />
            <Assignment
              label={say("Backup guide")}
              name={group.backupGuideName}
              // Backup guides are assigned from the team screen.
              action={
                onEditAssignment && (
                  <Link href="/management/team" className={SLOT_CLASS}>
                    <Plus className={UI_ICON.sm} />{" "}{say("Assign backup")}
                  </Link>
                )
              }
            />
            <Assignment
              label={say("Operations owner")}
              name={group.operationsOwnerName}
              action={addSlot("Assign owner")}
            />
            <Assignment
              label={say("Visa owner")}
              name={group.visaOwnerName}
              action={addSlot("Assign owner")}
            />
            <Assignment
              label={say("Finance owner")}
              name={group.financeOwnerName}
              action={addSlot("Assign owner")}
            />
            <Assignment
              label={say("Local coordinator")}
              name={group.localCoordinatorName}
              action={addSlot("Appoint coordinator")}
            />
          </div>
          <div className={`${UI_STACK.xs} items-start`}>
            <span className={UI_TEXT.caption}>
              {say("Local emergency contact")}
            </span>
            {emergencyContact ? (
              <span className={UI_TEXT.figure}>
                {emergencyContact}
              </span>
            ) : (
              (addSlot("Set emergency contact") ?? (
                <span className={UI_TEXT.bodyMuted}>—</span>
              ))
            )}
          </div>
        </section>

        {/* No messaging gateway is connected, so this routes to the channels
            that do exist rather than offering a send button that cannot send.
            Per-booking reminders, which are real and logged, live on the
            Pilgrims and Documents tabs. */}
        <section className={`${UI_STACK.card} border-t border-border pt-6 lg:border-t-0 lg:pt-0 lg:pl-6`}>
          <SectionHeading title={say("Communication")} />
          {hasChannels ? (
            <dl className="flex flex-col divide-y divide-border/60">
              {group.guideWhatsappLink && (
              <div className="flex items-center justify-between py-2.5">
                <dt className={UI_TEXT.meta}>{say("Guide WhatsApp group")}</dt>
                <dd>
                  <a
                  href={group.guideWhatsappLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  {say("Open group chat")}
                </a>
                </dd>
              </div>
              )}
              {group.pilgrimBroadcastLink && (
              <div className="flex items-center justify-between py-2.5">
                <dt className={UI_TEXT.meta}>{say("Pilgrim broadcast list")}</dt>
                <dd>
                  <a
                  href={group.pilgrimBroadcastLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-primary hover:underline"
                >
                  {say("Open broadcast list")}
                </a>
                </dd>
              </div>
              )}
              {group.emergencyPhone && (
              <div className="flex items-center justify-between py-2.5">
                <dt className={UI_TEXT.meta}>{say("Emergency phone")}</dt>
                <dd>
                  <a
                    href={`tel:${group.emergencyPhone}`}
                    className="flex items-center gap-1.5 text-xs tabular-nums text-foreground hover:text-primary"
                  >
                    <Phone className={UI_ICON.smMuted} />
                    {group.emergencyPhone}
                  </a>
                </dd>
              </div>
              )}
            </dl>
          ) : (
            <p className={UI_TEXT.bodyMuted}>
              {say("No group chat, broadcast list or emergency phone on this group.")}
            </p>
          )}
        </section>
      </Card>

      {/* Day-of-departure run sheet */}
      <Card className="gap-4">
        <SectionHeading
          title={say("Day-of-departure run sheet")}
          act={
            can.exportReports && (
              <Button variant="outline" size="sm" onClick={exportRunSheet}>
                <Download />{" "}{say("Export Run Sheet")}
              </Button>
            )
          }
        />
        {timeline.length > 0 ? (
          <ol className={`${UI_STACK.card} sm:flex-row sm:gap-0`}>
            {timeline.map((step) => (
              <li
                key={step.label}
                className="relative flex-1 border-t-2 border-primary/30 pt-3 pr-4"
              >
                <span
                  aria-hidden="true"
                  className="absolute -top-[5px] left-0 size-2 rounded-full bg-primary"
                />
                <p className="text-2xl font-semibold tabular-nums text-foreground">
                  {formatTime(step.at)}
                </p>
                <p className={UI_TEXT.body}>{say(step.label)}</p>
                <p className={`${UI_TEXT.caption} tabular-nums`}>
                  {formatDate(step.at, locale)}
                  {step.note ? ` · ${step.note}` : ""}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className={UI_TEXT.bodyMuted}>
            {say("No outbound flight scheduled yet.")}
          </p>
        )}
        {!assemblyAt && (
          <p className={UI_TEXT.meta}>
            {say("Meet at")}{" "}{meetingPoint}{say(". Assembly time to be confirmed.")}
          </p>
        )}
        <div className="grid gap-4 border-t border-border/60 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <RunSheetItem
            label={say("Guide")}
            value={group.primaryGuideName ?? "Not assigned"}
          />
          <RunSheetItem
            label={say("Emergency contact")}
            value={emergencyContact ?? "Not set"}
          />
          <RunSheetItem
            label={say("Transport pickup")}
            value={firstTransport?.routeLabel ?? "Not scheduled"}
          />
          <RunSheetItem
            label={say("Last updated")}
            value={formatDate(group.updatedAt, locale)}
          />
        </div>
      </Card>

      {/* Tasks */}
      <Card className="gap-4">
        <SectionHeading
          title={say("Tasks")}
          act={
            can.manageTasks && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCreateTaskOpen(true)}
              >
                <Plus />{" "}{say("Create Task")}
              </Button>
            )
          }
        />
        {tasks.length === 0 ? (
          <EmptyState title={say("No tasks for this group")} />
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <Table>
              <TableHeader>
                <TableRow className={UI_TABLE.headerRow}>
                  {["Task", "Owner", "Due", "Category", "Status", ""].map(
                    (label) => (
                      <TableHead
                        key={label}
                        className={cn(
                          UI_TABLE.head,
                          // The action column stays put at the right edge.
                          !label && "sticky right-0 w-32 bg-card",
                        )}
                      >
                        {label}
                      </TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody className={UI_TABLE.body}>
                {tasks.map((task) => (
                  <TableRow key={task.id} className="hover:bg-muted/50">
                    <TableCell className={UI_TABLE.cell}>
                      <p className={UI_TEXT.body}>{task.title}</p>
                      {task.description && (
                        <TaskNote text={task.description} />
                      )}
                    </TableCell>
                    <TableCell className={UI_TABLE.cell}>
                      <PersonChip name={task.ownerName} />
                    </TableCell>
                    <TableCell className={UI_TABLE.cell}>
                      <span className="text-xs text-foreground">
                        {task.dueLabel}
                      </span>
                      <span className={`${UI_TEXT.caption} block tabular-nums`}>
                        {task.status === "COMPLETE" && say("Was due")}
                        {formatDate(task.dueAt, locale)}
                      </span>
                    </TableCell>
                    <TableCell className={`${UI_TEXT.meta} px-3 py-3`}>
                      {say(TASK_CATEGORY_LABELS[task.category])}
                    </TableCell>
                    <TableCell className={UI_TABLE.cell}>
                      <TaskStatusBadge value={task.status} />
                    </TableCell>
                    <TableCell className="sticky right-0 bg-card px-3 py-3 text-right">
                      {can.manageTasks && (
                        <Button
                          variant="ghost"
                          size="xs"
                          disabled={isPending && busyTaskId === task.id}
                          onClick={() =>
                            setTaskStatus(task, task.status !== "COMPLETE")
                          }
                        >
                          {isPending && busyTaskId === task.id ? (
                            <Loader2 className="animate-spin" />
                          ) : task.status === "COMPLETE" ? (
                            <RotateCcw />
                          ) : (
                            <CheckCircle2 />
                          )}
                          {task.status === "COMPLETE" ? say("Reopen") : say("Complete")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
};

const INBOX_BACK_LINK =
  /(?:Raised from an Inbox conversation:\s*)?(\/inbox\?conversation=[\w-]+)/;

/** A task raised from the Inbox carries its thread's address; show it as a link. */
function TaskNote({ text }: { text: string }) {
  const say = useDataLabel();
  const thread = text.match(INBOX_BACK_LINK);
  const note = (thread ? text.replace(thread[0], "") : text).trim();
  return (
    <div className="flex max-w-90 items-center gap-2 text-xs text-muted-foreground">
      {note && <p className="truncate">{note}</p>}
      {thread && (
        <Link
          href={thread[1]}
          className="shrink-0 text-primary hover:underline"
        >
          {say("Inbox thread ↗")}
        </Link>
      )}
    </div>
  );
}

function RunSheetItem({ label, value }: { label: string; value: string }) {
  return (
    <div className={UI_STACK.xxs}>
      <span className={UI_TEXT.caption}>{label}</span>
      <span className={UI_TEXT.body}>{value}</span>
    </div>
  );
}

export default GuideOperationsTab;
