"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { plural } from "@/lib/copilot/sales/format";
import SectionHeading from "@/components/shared/section-heading";
import { DataTable } from "@/components/data-table/data-table";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import {
  DollarSign,
  MegaphoneIcon,
  MoreHorizontal,
  Plus,
  Ticket,
  Wallet,
  Wallet2,
  WalletCards,
} from "lucide-react";
import React, { useMemo, useState } from "react";

import {
  PermissionDenied,
  ProgressBar,
} from "../../../components/status-badges";
import type {
  DepartureGroupBooking,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  DepartureGroupPricing,
  DepartureGroupPaymentSummary,
  GroupActivityLog,
} from "../../../types";
import {
  formatHeadlineAmount,
  formatLedgerAmount,
} from "../../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { buildPaymentLedgerColumns } from "./payments-columns";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadRecordPaymentDialog = () =>
  import("../record-payment-dialog");
const RecordPaymentDialog = lazyDialog(loadRecordPaymentDialog);
const loadSelectBookingDialog = () =>
  import("../select-booking-dialog");
const SelectBookingDialog = lazyDialog(loadSelectBookingDialog);
import DepartureSafetyCard from "../departure-safety-card";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import type { GroupFinancialSafety } from "@/lib/data/finance/group-safety";
const loadSendReminderDialog = () =>
  import("../send-reminder-dialog");
const SendReminderDialog = lazyDialog(loadSendReminderDialog);

interface PaymentsTabProps {
  financialSafety: GroupFinancialSafety | null;
  recordIds?: string[];
  payments: DepartureGroupPaymentSummary | null;
  /** The ledger is booking-level: money is owed by a booking, not a pilgrim. */
  bookings: DepartureGroupBooking[];
  manifest: DepartureGroupManifestRow[];
  pricing: DepartureGroupPricing;
  group: DepartureGroupListItem;
  /** The group's trail, read to show when a booking was last chased. */
  activity: GroupActivityLog[];
  role: StaffRole;
}

/**
 * The group's money, read from the bookings rather than recomputed from list
 * prices: a booking carries its own agreed per-person rate, which is what was
 * actually sold, and the group's list price is only the sticker price it
 * started from. Collecting is a booking-level act, so the ledger, the row
 * actions and the reminders all key off the booking.
 */
const PaymentsTab = ({
  recordIds,
  payments,
  bookings,
  manifest,
  pricing,
  group,
  activity,
  role,
  financialSafety,
}: PaymentsTabProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [paymentBookingId, setPaymentBookingId] = useState<string | null>(null);
  const [reminderBookingId, setReminderBookingId] = useState<string | null>(
    null,
  );
  const [search, setSearch] = useState("");
  /** Which action the booking picker is currently choosing a booking for. */
  const [picking, setPicking] = useState<"PAYMENT" | "REMINDER" | null>(null);

  const affectedIds = recordIds ? new Set(recordIds) : null;
  const visibleBookings = affectedIds ? bookings.filter((booking) => affectedIds.has(booking.id)) : bookings;
  const currency = pricing.currency || payments?.currency || "LKR";

  /** Cancelled bookings are history, not something to collect against. */
  const liveBookings = useMemo(
    () => bookings.filter((booking) => booking.bookingStatus !== "CANCELLED"),
    [bookings],
  );

  const bookingsById = useMemo(
    () => new Map(bookings.map((booking) => [booking.id, booking])),
    [bookings],
  );

  const travellersByBooking = useMemo(() => {
    const map = new Map<string, DepartureGroupManifestRow[]>();
    for (const row of manifest) {
      const rows = map.get(row.bookingId);
      if (rows) rows.push(row);
      else map.set(row.bookingId, [row]);
    }
    return map;
  }, [manifest]);

  /**
   * Overdue comes from the summary the server built, so the count, the money
   * and the per-row flag are all the same decision. Recomputing it here against
   * `Date.now()` would drift from the figure printed beside it and differ
   * between the server render and the client one.
   */
  const overdueBookingIds = useMemo(
    () => new Set(payments?.overdueBookingIds ?? []),
    [payments],
  );

  /** Bookings a payment or a chase can actually be aimed at. */
  const owingBookings = useMemo(
    () => {
      const affected = recordIds ? new Set(recordIds) : null;
      return liveBookings.filter((booking) => booking.outstandingBalance > 0 && (!affected || affected.has(booking.id)));
    },
    [liveBookings, recordIds],
  );

  if (!payments || !can.viewFinance) {
    return (
      <Card>
        <PermissionDenied what={say("Group finance")} />
      </Card>
    );
  }

  const collectedPercent =
    payments.expectedRevenue === 0
      ? 0
      : Math.round((payments.collectedAmount / payments.expectedRevenue) * 100);

  const overdueBookings = liveBookings.filter((booking) =>
    overdueBookingIds.has(booking.id),
  ).length;
  const owing = liveBookings.filter(
    (booking) => booking.outstandingBalance > 0,
  ).length;
  // A deposit is money actually received; a refund-pending balance is a
  // liability, so it must never be counted as a collection.
  const depositCollected = liveBookings.filter(
    (booking) => booking.amountPaid > 0,
  ).length;

  /**
   * Header actions always name their target. With one candidate that is
   * unambiguous and the picker is skipped; with several the operator chooses,
   * because "record a payment" against the wrong family is a real error and
   * guessing a default hides it.
   */
  const startAction = (kind: "PAYMENT" | "REMINDER") => {
    if (owingBookings.length === 0) {
      toast.add({
        title: say("Nothing outstanding"),
        description: say("Every live booking on this group is paid in full."),
      });
      return;
    }
    if (owingBookings.length === 1) {
      const id = owingBookings[0].id;
      if (kind === "PAYMENT") setPaymentBookingId(id);
      else setReminderBookingId(id);
      return;
    }
    setPicking(kind);
  };

  const query = search.trim().toLowerCase();
  const matchingBookings = query
    ? visibleBookings.filter((booking) =>
        `${booking.primaryContactName} ${booking.bookingReference}`
          .toLowerCase()
          .includes(query),
      )
    : visibleBookings;

  const hasActions = (booking: DepartureGroupBooking) =>
    booking.bookingStatus !== "CANCELLED" &&
    (can.recordPayments || can.sendGroupCommunications);

  /** Shared by the row's "..." button and its right-click menu. */
  const renderMenuItems = (booking: DepartureGroupBooking) => {
    if (!hasActions(booking)) return null;
    return (
      <>
        {can.recordPayments && (
          <DropdownMenuItem
            disabled={booking.outstandingBalance <= 0}
            onClick={() => setPaymentBookingId(booking.id)}
          >
            <Wallet />{" "}{say("Record Payment")}
          </DropdownMenuItem>
        )}
        {can.sendGroupCommunications && (
          <DropdownMenuItem onClick={() => setReminderBookingId(booking.id)}>
            <MegaphoneIcon />{" "}{say("Draft payment reminder")}
          </DropdownMenuItem>
        )}
      </>
    );
  };

  const columns = buildPaymentLedgerColumns({ say,
    currency,
    overdueBookingIds,
    renderActions: (booking) =>
      hasActions(booking) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={td("paymentActions", { reference: booking.bookingReference })}
              >
                <MoreHorizontal />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {renderMenuItems(booking)}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
  });

  return (
    <div className={UI_STACK.page}>
      <KpiRow>
        <KpiCard
          title={say("Expected revenue")}
          value={formatHeadlineAmount(payments.expectedRevenue, currency)}
          valueTitle={formatLedgerAmount(payments.expectedRevenue, currency)}
          desc={td("liveBookings", { count: liveBookings.length })}
          icon={<DollarSign className={UI_ICON.mdMuted} />}
        />
        <KpiCard
          title={say("Collected")}
          value={formatHeadlineAmount(payments.collectedAmount, currency)}
          valueTitle={formatLedgerAmount(payments.collectedAmount, currency)}
          // Refunds only take space when there is money to give back.
          desc={
            <>
              {collectedPercent}{say("% of expected")}
              {payments.refundPendingAmount > 0 && (
                <span className={cn("block", TONE_TEXT.warning)}>
                  {say("Refund pending:")}{" "}
                  {formatLedgerAmount(payments.refundPendingAmount, currency)}
                </span>
              )}
            </>
          }
          valueClassName={
            collectedPercent >= 100 ? TONE_TEXT.success : undefined
          }
          icon={<Ticket className={UI_ICON.mdMuted} />}
        />
        <KpiCard
          title={say("Outstanding")}
          value={formatHeadlineAmount(payments.outstandingAmount, currency)}
          valueTitle={formatLedgerAmount(payments.outstandingAmount, currency)}
          desc={
            <>
              {owing}{" "}{say("booking")}{owing === 1 ? "" : "s"}{" "}{say("still owing")}
              {payments.overdueAmount > 0 && (
                <span className="block whitespace-nowrap font-medium text-destructive">
                  {say("Overdue:")}{" "}
                  {formatHeadlineAmount(payments.overdueAmount, currency)}
                </span>
              )}
            </>
          }
          icon={<Wallet2 className={UI_ICON.mdMuted} />}
        />
        <KpiCard
          title={say("Supplier payables")}
          value={
            can.viewSupplierCosts
              ? formatHeadlineAmount(payments.supplierPayablesDue, currency)
              : "Hidden"
          }
          valueTitle={
            can.viewSupplierCosts
              ? formatLedgerAmount(payments.supplierPayablesDue, currency)
              : undefined
          }
          desc={
            can.viewSupplierCosts
              ? say("Hotels and transport")
              : say("Your role cannot see costs")
          }
          icon={<WalletCards className={UI_ICON.mdMuted} />}
        />
      </KpiRow>

      {financialSafety && <DepartureSafetyCard safety={financialSafety} />}

      {/* Readiness links — the money facts that gate departure. */}
      <Card className="gap-4">
        <SectionHeading
          title={say("Payment readiness")}
          act={
            <span className={UI_TEXT.meta}>
              {say("Finance owner:")}{" "}{group.financeOwnerName ?? say("Unassigned")}
            </span>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={UI_STACK.field}>
            <span className={UI_TEXT.meta}>
              {say("Deposit collected")}
            </span>
            <span className={UI_TEXT.figure}>
              {depositCollected} / {td("bookings", { count: liveBookings.length })}
            </span>
            <ProgressBar
              percent={
                liveBookings.length === 0
                  ? 0
                  : Math.round((depositCollected / liveBookings.length) * 100)
              }
            />
          </div>
          <div className={UI_STACK.field}>
            <span className={UI_TEXT.meta}>
              {say("Not yet paid in full")}
            </span>
            <span className={UI_TEXT.figure}>
              {owing}
            </span>
          </div>
          <div className={UI_STACK.field}>
            <span className={UI_TEXT.meta}>
              {say("Overdue balances")}
            </span>
            <span
              className={cn(
                "text-sm tabular-nums",
                overdueBookings > 0 ? "text-destructive" : "text-foreground",
              )}
            >
              {overdueBookings}
            </span>
          </div>
          <div className={UI_STACK.field}>
            <span className={UI_TEXT.meta}>
              {say("Advance deposit")}
            </span>
            <span className={UI_TEXT.figure}>
              {pricing.advanceDeposit === null
                ? "—"
                : formatLedgerAmount(pricing.advanceDeposit, currency)}
            </span>
          </div>
        </div>
      </Card>

      <DataTable
        header={{
          title: say("Payment ledger"),
          actions: [
            can.recordPayments && {
              label: say("Record Payment"),
              icon: <Plus />,
              variant: "secondary",
              size: "sm",
              onSelect: () => startAction("PAYMENT"),
            },
            can.sendGroupCommunications && {
              label: say("Draft reminder"),
              icon: <MegaphoneIcon />,
              variant: "ghost",
              size: "sm",
              onSelect: () => startAction("REMINDER"),
            },
          ],
        }}
        columns={columns}
        data={matchingBookings}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={say("Search by name or booking reference...")}
        emptyMessage={
          visibleBookings.length
            ? say("No bookings match this search.")
            : say("No bookings to collect against yet.")
        }
        getRowId={(booking) => booking.id}
        contextMenuContents={renderMenuItems}
      />

      <MountWhenOpened open={picking !== null}>
        <SelectBookingDialog
          title={
            picking === "PAYMENT"
              ? say("Record a payment for which booking?")
              : say("Draft a reminder for which booking?")
          }
          description={td("owing", { count: owingBookings.length })}
          bookings={owingBookings}
          currency={currency}
          overdueBookingIds={overdueBookingIds}
          open={picking !== null}
          onSelect={(id) => {
            if (picking === "PAYMENT") setPaymentBookingId(id);
            else setReminderBookingId(id);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      </MountWhenOpened>

      {can.recordPayments && (
        <MountWhenOpened open={paymentBookingId !== null}>
          <RecordPaymentDialog
            booking={
              paymentBookingId
                ? (bookingsById.get(paymentBookingId) ?? null)
                : null
            }
            currency={currency}
            open={paymentBookingId !== null}
            onClose={() => setPaymentBookingId(null)}
          />
        </MountWhenOpened>
      )}

      {can.sendGroupCommunications && (
        <MountWhenOpened open={reminderBookingId !== null}>
          <SendReminderDialog
            kind={reminderBookingId ? "PAYMENT" : null}
            booking={
              reminderBookingId
                ? (bookingsById.get(reminderBookingId) ?? null)
                : null
            }
            travellers={travellersByBooking.get(reminderBookingId ?? "") ?? []}
            group={group}
            activity={activity}
            role={role}
            currency={currency}
            open={reminderBookingId !== null}
            onClose={() => setReminderBookingId(null)}
          />
        </MountWhenOpened>
      )}
    </div>
  );
};

export default PaymentsTab;
