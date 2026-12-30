"use client";

import { Button } from "@/components/ui/button";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import {
  DetailSection,
  Row,
  RowList,
} from "@/components/shared/detail-field";
import { UI_DIALOG, UI_ROW, UI_STACK, UI_TEXT, UI_ICON } from "@/design-tokens";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  PermissionDenied,
  ToneBadge,
} from "@/components/ui/tone-badge";
import { toast } from "@/components/ui/toast";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useState } from "react";

import type { PilgrimCapabilities } from "@/lib/access/pilgrims-access";
import type { PilgrimProfile } from "../../../types";
import {
  recordPilgrimPaymentAction,
  sendPaymentReminderAction,
} from "../../../actions";
import { formatExactLKR } from "../../../utils";
import { CircleCheck, DollarSign, Wallet } from "lucide-react";

export default function PaymentsTab({
  profile,
  can,
}: {
  profile: PilgrimProfile;
  can: PilgrimCapabilities;
}) {
  const router = useRouter();
  const journey = profile.activeJourneyRaw;
  const [recordOpen, setRecordOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (!can.viewPayments) return <PermissionDenied what="Payments" />;
  if (!journey)
    return (
      <EmptyState
        title="No active journey"
        description="Payments apply once this pilgrim is enrolled on a group."
      />
    );

  const refresh = () => router.refresh();

  const recordPayment = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;
    setBusy(true);
    const result = await recordPilgrimPaymentAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      bookingId: journey.booking_id,
      amount: value,
      note,
    });
    setBusy(false);
    if (!result.ok)
      return toast.add({
        title: "Could not record payment",
        description: result.error,
      });
    toast.add({ title: "Payment recorded" });
    setRecordOpen(false);
    setAmount("");
    setNote("");
    refresh();
  };

  const remind = async () => {
    await sendPaymentReminderAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      amountDue: journey.outstanding_balance,
    });
    toast.add({ title: "Reminder noted. No message was sent." });
    refresh();
  };

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard
          icon={<DollarSign className={UI_ICON.mdMuted} />}
          title="Total Booking Value"
          value={formatExactLKR(journey.total_booking_value)}
        />
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title="Paid" value={formatExactLKR(journey.amount_paid)} />
        <KpiCard
          icon={<Wallet className={UI_ICON.mdMuted} />}
          title="Outstanding"
          value={formatExactLKR(journey.outstanding_balance)}
          desc={
            journey.next_due_at
              ? `Next due ${new Date(journey.next_due_at).toLocaleDateString()}`
              : "No due date set"
          }
        />
      </KpiRow>

      <DetailSection
        title="Payment Milestones"
        act={
          <ToneBadge
            tone={
              journey.payment_status === "OVERDUE"
                ? "danger"
                : journey.outstanding_balance > 0
                  ? "warning"
                  : "success"
            }
            label={journey.payment_status.replace(/_/g, " ")}
          />
        }
      >
        {profile.paymentMilestones.length === 0 ? (
          <EmptyState
            title="No milestones recorded"
            description="Milestones are seeded from the package's payment schedule when a booking is created."
          />
        ) : (
          <RowList>
            {profile.paymentMilestones.map((m) => {
              const paid = m.paid_amount >= m.amount;
              const partial = !paid && m.paid_amount > 0;
              return (
                <Row
                  key={m.id}
                  title={m.label}
                  meta={
                    paid
                      ? `Paid${m.paid_at ? ` · ${new Date(m.paid_at).toLocaleDateString()}` : ""}`
                      : m.due_at
                        ? `Due ${new Date(m.due_at).toLocaleDateString()}`
                        : "Due on booking"
                  }
                  aside={
                    <div className={UI_ROW.default}>
                      <span className={`${UI_TEXT.figure} font-medium`}>
                        {formatExactLKR(m.amount)}
                      </span>
                      <ToneBadge
                        tone={
                          paid ? "success" : partial ? "warning" : "neutral"
                        }
                        label={paid ? "Paid" : partial ? "Partial" : "Due"}
                      />
                    </div>
                  }
                />
              );
            })}
          </RowList>
        )}
        {can.recordPayments && (
          <div className={UI_ROW.actions}>
            <Button size="sm" onClick={() => setRecordOpen(true)}>
              Record Payment
            </Button>
            <Button size="sm" variant="outline_without_border" onClick={remind}>
              Log Payment Reminder
            </Button>
          </div>
        )}
      </DetailSection>

      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent className={`${UI_DIALOG.md} gap-4`}>
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
          </DialogHeader>
          <div className={UI_STACK.md}>
            <Input
              type="number"
              aria-label="Amount (LKR)"
              placeholder="Amount (LKR)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Input
              aria-label="Note (optional)"
              placeholder="Note (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button onClick={recordPayment} disabled={busy || !amount}>
              Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
