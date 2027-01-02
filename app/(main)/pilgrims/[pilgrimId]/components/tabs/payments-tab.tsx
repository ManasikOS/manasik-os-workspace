"use client";

import { useLocale } from "next-intl";
import { PermissionDenied } from "@/app/(main)/departure-groups/components/status-badges";
import { useTranslations } from "next-intl";
import { formatDate } from "@/app/(main)/departure-groups/utils";
import { useDataLabel } from "@/lib/i18n/use-data-label";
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
import { SelectMenu } from "@/components/shared/form-field";
import {
  EmptyState,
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

const PAYMENT_METHODS = [
  ["CASH", "Cash"],
  ["BANK_TRANSFER", "Bank Transfer"],
  ["CARD", "Card"],
  ["CHEQUE", "Cheque"],
  ["ONLINE", "Online"],
] as const;

export default function PaymentsTab({
  profile,
  can,
}: {
  profile: PilgrimProfile;
  can: PilgrimCapabilities;
}) {
  const locale = useLocale();
  const td = useTranslations("pilgrims");
  const say = useDataLabel();
  const router = useRouter();
  const journey = profile.activeJourneyRaw;
  const [recordOpen, setRecordOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (!can.viewPayments) return <PermissionDenied what="Payments" />;
  if (!journey)
    return (
      <EmptyState
        title={say("No active journey")}
        description={say("Payments apply once this pilgrim is enrolled on a group.")}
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
      method,
      referenceNumber,
      note,
    });
    setBusy(false);
    if (!result.ok)
      return toast.add({
        title: say("Could not record payment"),
        description: result.error,
      });
    toast.add({ title: result.pendingVerification ? say("Payment waiting for verification") : say("Payment recorded") });
    setRecordOpen(false);
    setAmount("");
    setMethod("CASH");
    setReferenceNumber("");
    setNote("");
    refresh();
  };

  const remind = async () => {
    await sendPaymentReminderAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      amountDue: journey.outstanding_balance,
    });
    toast.add({ title: say("Reminder noted. No message was sent.") });
    refresh();
  };

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard
          icon={<DollarSign className={UI_ICON.mdMuted} />}
          title={say("Total Booking Value")}
          value={formatExactLKR(journey.total_booking_value)}
        />
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title={say("Paid")} value={formatExactLKR(journey.amount_paid)} />
        <KpiCard
          icon={<Wallet className={UI_ICON.mdMuted} />}
          title={say("Outstanding")}
          value={formatExactLKR(journey.outstanding_balance)}
          desc={
            journey.next_due_at
              ? td("nextDue", { date: formatDate(journey.next_due_at, locale) })
              : say("No due date set")
          }
        />
      </KpiRow>

      <DetailSection
        title={say("Payment Milestones")}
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
            title={say("No milestones recorded")}
            description={say("Milestones are seeded from the package's payment schedule when a booking is created.")}
          />
        ) : (
          <RowList>
            {profile.paymentMilestones.map((m) => {
              const paid = m.paid_amount >= m.amount;
              const partial = !paid && m.paid_amount > 0;
              return (
                <Row
                  key={m.id}
                  title={say(m.label)}
                  meta={
                    paid
                      ? `${say("Paid")}${m.paid_at ? ` · ${formatDate(m.paid_at, locale)}` : ""}`
                      : m.due_at
                        ? td("due", { date: formatDate(m.due_at, locale) })
                        : say("Due on booking")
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
                        label={paid ? say("Paid") : partial ? say("Partial") : say("Due")}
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
              {say("Record Payment")}
            </Button>
            <Button size="sm" variant="outline_without_border" onClick={remind}>
              {say("Log Payment Reminder")}
            </Button>
          </div>
        )}
      </DetailSection>

      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent className={`${UI_DIALOG.md} gap-4`}>
          <DialogHeader>
            <DialogTitle>{say("Record payment")}</DialogTitle>
          </DialogHeader>
          <div className={UI_STACK.md}>
            <Input
              type="number"
              aria-label={say("Amount (LKR)")}
              placeholder={say("Amount (LKR)")}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <SelectMenu
              label={say("Payment method")}
              value={method}
              options={PAYMENT_METHODS.map(([value, label]) => ({ value, label: say(label) }))}
              onChange={setMethod}
            />
            <Input
              aria-label={say("Reference number")}
              placeholder={say("Reference number")}
              maxLength={120}
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
            />
            {!referenceNumber.trim() && (
              <p className={UI_TEXT.meta}>
                {say("Without a reference number, Finance must verify this payment before the balance changes")}
              </p>
            )}
            <Input
              aria-label={say("Note (optional)")}
              placeholder={say("Note (optional)")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordOpen(false)}>
              {say("Cancel")}
            </Button>
            <Button onClick={recordPayment} disabled={busy || !amount}>
              {say("Record")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
