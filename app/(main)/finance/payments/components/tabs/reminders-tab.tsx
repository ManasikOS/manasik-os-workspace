"use client";

import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/tone-badge";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { buildReminderQueue, REMINDER_VARIABLES, reminderTemplateValues } from "@/lib/finance/reminder-queue";
import { countBodyVariables, renderTemplateText } from "@/lib/whatsapp/template-params";

import { draftDueRemindersAction, sendRemindersAction } from "../../../reminder-actions";
import { useFinance } from "../../finance-store";
import { formatDate, formatExactCurrency } from "../../utils";

const BATCH_LIMIT = 25;

/** Drafted reminders wait here until someone approves them. */
export default function RemindersTab() {
  const { snapshot } = useFinance();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);

  const queue = useMemo(
    () => buildReminderQueue(snapshot.paymentReminders, snapshot.paymentPlanMilestones),
    [snapshot.paymentReminders, snapshot.paymentPlanMilestones],
  );
  // Only templates whose variables can all be filled from a booking.
  const templates = snapshot.reminderTemplates.filter((t) => countBodyVariables(t.components) <= REMINDER_VARIABLES.length);
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const template = templates.find((t) => t.id === templateId);

  const selected = queue.filter((item) => picked.includes(item.id)).map((item) => item.id);
  const previewItem = queue.find((item) => item.id === selected[0]) ?? queue[0];

  const draftDue = () =>
    startTransition(async () => {
      const result = await draftDueRemindersAction();
      if (!result.ok) return void toast.add({ title: result.error });
      toast.add({ title: result.created ? `${result.created} reminder(s) drafted.` : "No new reminders are due today." });
      router.refresh();
    });

  const send = () =>
    startTransition(async () => {
      const result = await sendRemindersAction({ reminderIds: selected, templateId });
      if (!result.ok) return void toast.add({ title: result.error });
      const { sent, skipped, failed } = result.summary;
      if (sent) toast.add({ title: `${sent} reminder(s) sent.` });
      if (skipped) toast.add({ title: `${skipped} skipped: nothing owed, opted out, or already handled.` });
      if (failed.length) toast.add({ title: `${failed.length} not sent. ${failed[0].bookingReference}: ${failed[0].error}` });
      setPicked([]);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-3">
        <p className="text-sm text-muted-foreground">
          Reminders are drafted 3 days before a due date, on the day, and 3 and 10 days after. Nothing is sent until you approve it.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            WhatsApp template
            <select
              className="h-9 min-w-56 rounded-md border border-border bg-background px-2 text-sm text-foreground"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
            >
              {templates.length === 0 && <option value="">No approved template</option>}
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.language})</option>
              ))}
            </select>
          </label>
          <Button onClick={send} disabled={pending || !template || selected.length === 0}>
            Approve and send{selected.length ? ` (${selected.length})` : ""}
          </Button>
          <Button variant="outline" onClick={draftDue} disabled={pending}>
            Check for due reminders
          </Button>
        </div>
        {templates.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Add an approved WhatsApp template in Settings. Its variables are filled in this order: {REMINDER_VARIABLES.join(", ")}.
          </p>
        ) : (
          template && previewItem && (
            <p className="whitespace-pre-line rounded-md border border-border p-3 text-sm">
              {renderTemplateText(template.components, reminderTemplateValues(previewItem))}
            </p>
          )
        )}
      </Card>

      {queue.length === 0 ? (
        <EmptyState title="No reminders waiting" description="Drafts appear here when an unpaid instalment reaches a reminder date." />
      ) : (
        <div className="overflow-x-auto rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    aria-label={`Select the first ${BATCH_LIMIT}`}
                    checked={selected.length > 0 && selected.length === Math.min(queue.length, BATCH_LIMIT)}
                    onCheckedChange={(checked) => setPicked(checked ? queue.slice(0, BATCH_LIMIT).map((item) => item.id) : [])}
                  />
                </TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Instalment</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select ${item.contactName}, ${item.bookingReference}`}
                      checked={selected.includes(item.id)}
                      disabled={!selected.includes(item.id) && selected.length >= BATCH_LIMIT}
                      onCheckedChange={(checked) =>
                        setPicked(checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))
                      }
                    />
                  </TableCell>
                  <TableCell>
                    {item.contactName}
                    <span className="block text-xs text-muted-foreground">{item.bookingReference}</span>
                  </TableCell>
                  <TableCell>{item.milestoneLabel}</TableCell>
                  <TableCell>{item.dueAt ? formatDate(item.dueAt) : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatExactCurrency(item.amountDue, item.currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
