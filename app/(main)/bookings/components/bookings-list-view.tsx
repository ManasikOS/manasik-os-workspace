"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useMemo, useState } from "react";
import { Plus, TriangleAlert, CalendarCheck, CircleCheck, Wallet } from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { DataTable } from "@/components/data-table/data-table";
import { KpiCard } from "@/components/data-table/kpi-card";
import PageHeader from "@/components/shared/page-header";
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type {
  CrossGroupBookingRow,
  GroupPickerOption,
} from "@/lib/data/operations/bookings-repository";
import { formatTotals, totalsByCurrency } from "@/lib/finance/currency-totals";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { formatExactCurrency } from "@/app/(main)/departure-groups/utils";

import { buildBookingColumns } from "./bookings-columns";
import NewBookingDialog from "./new-booking-dialog";

type StatusFilter = "ALL" | CrossGroupBookingRow["bookingStatus"] | "AT_RISK";

const STATUS_LABELS: Record<StatusFilter, string> = {
  ALL: "All",
  HELD: "Held",
  DEPOSIT_PENDING: "Deposit Pending",
  CONFIRMED: "Confirmed",
  WAITLIST: "Waitlisted",
  CANCELLED: "Cancelled",
  AT_RISK: "Payment at Risk",
};

interface BookingsListViewProps {
  bookings: CrossGroupBookingRow[];
  groupOptions: GroupPickerOption[];
  can: DepartureGroupCapabilities;
}

export default function BookingsListView({
  bookings,
  groupOptions,
  can,
}: BookingsListViewProps) {
  const td = useTranslations("bookings");
  const say = useDataLabel();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [pickerOpen, setPickerOpen] = useState(false);
  const columns = useMemo(
    () => buildBookingColumns({ showFinance: can.viewFinance, say, td }),
    [can.viewFinance, say, td],
  );

  const [now] = useState(() => Date.now());

  const isAtRisk = (b: CrossGroupBookingRow) =>
    b.bookingStatus !== "CANCELLED" &&
    b.outstandingBalance !== null &&
    b.outstandingBalance > 0 &&
    b.nextDueAt !== null &&
    Date.parse(b.nextDueAt) < now;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (status === "AT_RISK" && !isAtRisk(b)) return false;
      if (
        status !== "ALL" &&
        status !== "AT_RISK" &&
        b.bookingStatus !== status
      )
        return false;
      if (!needle) return true;
      return [
        b.bookingReference,
        b.primaryContactName,
        b.groupName,
        b.groupCode,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, search, status, now]);

  const confirmedCount = bookings.filter(
    (b) => b.bookingStatus === "CONFIRMED",
  ).length;
  const atRiskCount = bookings.filter(isAtRisk).length;
  const outstandingTotal = can.viewFinance
    ? totalsByCurrency(bookings, (b) => b.currency, (b) => b.outstandingBalance ?? 0)
    : {};

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <PageHeader
        title={say("Bookings")}
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Bookings", link: "/bookings" },
        ]}
        subTitle={say("Every booking across every departure group in one ledger.")}
        action={
          can.addBookings && (
            <Button onClick={() => setPickerOpen(true)}>
              <Plus />{" "}{say("New Booking")}
            </Button>
          )
        }
      />

      {/* Four across only from xl: a money figure overflows a narrower tile. */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={<CalendarCheck className={UI_ICON.mdMuted} />} title={say("Total bookings")} value={String(bookings.length)} />
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title={say("Confirmed")} value={String(confirmedCount)} />
        <KpiCard
          icon={<TriangleAlert className={UI_ICON.mdMuted} />}
          title={say("Payment at risk")}
          value={String(atRiskCount)}
          desc={
            atRiskCount > 0 ? (
              <span className={cn(UI_ROW.tight, TONE_TEXT.warning)}>
                <TriangleAlert className={UI_ICON.xs} />{" "}{say("Overdue next-payment date")}
              </span>
            ) : undefined
          }
        />
        {can.viewFinance && (
          <KpiCard
            icon={<Wallet className={UI_ICON.mdMuted} />}
            title={say("Outstanding balance")}
            value={formatTotals(outstandingTotal, formatExactCurrency)}
          />
        )}
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
        <TabsList mdShadow className="w-full">
          {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((key) => (
            <TabsTrigger key={key} value={key}>
              {say(STATUS_LABELS[key])}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable<CrossGroupBookingRow>
        heading={
          <div className="flex items-end justify-between">
            <SectionHeading title={status === "ALL" ? say("All bookings") : say(STATUS_LABELS[status])} />
            <span className={`${UI_TEXT.meta} min-w-fit`}>
              {td("count", { count: filtered.length })}
            </span>
          </div>
        }
        columns={columns}
        data={filtered}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={say("Search reference, contact, or group...")}
        emptyMessage={
          say(bookings.length ? "No bookings match this search or filter." : "No bookings yet.")
        }
        onRowClick={(booking) => router.push(`/bookings/${booking.id}`)}
        getRowId={(booking) => booking.id}
        resetPageToken={`${status}|${search}`}
        rowsAreButtons
        rowAriaLabel={(booking) => td("openBooking", { reference: booking.bookingReference })}
      />

      {can.addBookings && (
        <NewBookingDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          groupOptions={groupOptions}
        />
      )}
    </div>
  );
}
