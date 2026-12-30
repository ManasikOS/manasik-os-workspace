"use client";

import { useState } from "react";

import { KpiCard } from "@/components/data-table/kpi-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type {
  BookingCampaignAttribution,
  CampaignOption,
} from "@/lib/data/marketing/campaigns-repository";
import type { AttributionType } from "@/lib/types/campaigns";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { setBookingCampaignAction } from "@/app/(main)/campaigns/actions";
import { setBookingPayerAction } from "@/app/(main)/departure-groups/actions";
import type { DepartureGroupBooking, DepartureGroupListItem } from "@/app/(main)/departure-groups/types";
import {
  ROOM_TYPE_LABELS,
  formatDate,
  formatDateTime,
  formatExactCurrency,
} from "@/app/(main)/departure-groups/utils";

function Fact({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className={UI_STACK.xxs}>
      <span className={UI_TEXT.caption}>{label}</span>
      <span className={cn(UI_TEXT.body, mono && "tabular-nums")}>
        {value}
      </span>
    </div>
  );
}

export default function BookingOverviewTab({
  booking,
  group,
  currency,
  campaignAttribution,
  campaignOptions,
  can,
  onChanged,
}: {
  booking: DepartureGroupBooking;
  group: DepartureGroupListItem;
  currency: string;
  campaignAttribution: BookingCampaignAttribution;
  campaignOptions: CampaignOption[];
  can: DepartureGroupCapabilities;
  onChanged: () => void;
}) {
  const isHold = booking.bookingStatus === "HELD";
  const [campaignId, setCampaignId] = useState(
    campaignAttribution.campaignId ?? "NONE",
  );
  const [attributionType, setAttributionType] = useState<AttributionType>(
    campaignAttribution.attributionType,
  );
  const [savingAttribution, setSavingAttribution] = useState(false);

  const [payerName, setPayerName] = useState(booking.payerName ?? "");
  const [payerEmail, setPayerEmail] = useState(booking.payerEmail ?? "");
  const [savingPayer, setSavingPayer] = useState(false);

  const savePayer = async () => {
    setSavingPayer(true);
    const result = await setBookingPayerAction({
      bookingId: booking.id,
      departureGroupId: group.id,
      payerName: payerName.trim() || null,
      payerEmail: payerEmail.trim() || null,
    });
    setSavingPayer(false);
    if (!result.ok) {
      toast.add({ title: result.error ?? "Could not update the payer" });
      return;
    }
    toast.add({ title: "Payer updated" });
    onChanged();
  };

  const saveAttribution = async (
    nextCampaignId: string,
    nextAttributionType: AttributionType,
  ) => {
    setSavingAttribution(true);
    const result = await setBookingCampaignAction({
      bookingId: booking.id,
      groupId: group.id,
      campaignId: nextCampaignId === "NONE" ? null : nextCampaignId,
      attributionType: nextAttributionType,
    });
    setSavingAttribution(false);
    if (!result.ok) {
      toast.add({ title: result.error ?? "Could not update attribution" });
      return;
    }
    onChanged();
  };

  return (
        <div className={UI_STACK.page}>
          <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
            <Fact label="Travellers" value={booking.travellerCount} mono />
            <Fact
              label="Room occupancy"
              value={ROOM_TYPE_LABELS[booking.roomOccupancyPreference]}
            />
            <Fact label="Booked" value={formatDate(booking.bookedAt)} />
            <Fact label="Created" value={formatDate(booking.createdAt)} />
            {isHold && (
              <Fact
                label="Seat hold expires"
                value={formatDateTime(booking.seatHoldExpiresAt)}
              />
            )}
            {can.viewFinance && booking.nextDueAt && (
              <Fact
                label="Next payment due"
                value={formatDate(booking.nextDueAt)}
              />
            )}
          </Card>

          {can.viewFinance && (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                title="Total booking value"
                value={formatExactCurrency(booking.totalBookingValue, currency)}
              />
              <KpiCard
                title="Amount paid"
                value={formatExactCurrency(booking.amountPaid, currency)}
              />
              <KpiCard
                title="Outstanding balance"
                value={formatExactCurrency(
                  booking.outstandingBalance,
                  currency,
                )}
                desc={
                  booking.outstandingBalance > 0 ? (
                    <span className={TONE_TEXT.warning}>Payment due</span>
                  ) : (
                    <span className={TONE_TEXT.success}>Settled in full</span>
                  )
                }
              />
              <KpiCard
                title="Average per traveller"
                value={formatExactCurrency(
                  booking.packagePricePerPerson,
                  currency,
                )}
              />
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Card className={`${UI_STACK.md} p-4`}>
            <p className={UI_TEXT.bodyStrong}>
              Campaign attribution
            </p>
            {can.editGroupDetails ? (
              <>
                <div className={UI_STACK.field}>
                  <label className={UI_TEXT.labelMuted}>
                    Campaign
                  </label>
                  <Select
                    value={campaignId}
                    onValueChange={(v) => {
                      const next = v ?? "NONE";
                      setCampaignId(next);
                      saveAttribution(next, attributionType);
                    }}
                    disabled={savingAttribution}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">No campaign</SelectItem>
                      {campaignOptions.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {campaignId !== "NONE" && (
                  <div className={UI_STACK.field}>
                    <label className={UI_TEXT.labelMuted}>
                      Attribution
                    </label>
                    <Select
                      value={attributionType}
                      onValueChange={(v) => {
                        const next = (v ?? "UNKNOWN") as AttributionType;
                        setAttributionType(next);
                        saveAttribution(campaignId, next);
                      }}
                      disabled={savingAttribution}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DIRECT">Direct</SelectItem>
                        <SelectItem value="ASSISTED">Assisted</SelectItem>
                        <SelectItem value="UNKNOWN">Unknown</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </>
            ) : (
              <p className={UI_TEXT.meta}>
                {campaignOptions.find(
                  (c) => c.id === campaignAttribution.campaignId,
                )?.name ?? "No campaign attributed"}
              </p>
            )}
            </Card>

            <Card className={`${UI_STACK.md} p-4`}>
            <p className={UI_TEXT.bodyStrong}>Payer</p>
            <p className={UI_TEXT.meta}>
              Who is actually settling this booking, if different from the
              on-the-ground contact above.
            </p>
            {can.addBookings ? (
              <>
                <InputGroup>
                  <InputGroupAddon align="block-start">Name</InputGroupAddon>
                  <InputGroupInput
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder={booking.primaryContactName}
                  />
                </InputGroup>
                <InputGroup>
                  <InputGroupAddon align="block-start">Email</InputGroupAddon>
                  <InputGroupInput
                    type="email"
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="payer@example.com"
                  />
                </InputGroup>
                <Button
                  size="sm"
                  variant="outline_without_border"
                  className="self-start"
                  disabled={
                    savingPayer ||
                    (payerName.trim() === (booking.payerName ?? "") &&
                      payerEmail.trim() === (booking.payerEmail ?? ""))
                  }
                  onClick={savePayer}
                >
                  {savingPayer ? "Saving…" : "Save payer"}
                </Button>
              </>
            ) : (
              <p className={UI_TEXT.number}>
                {booking.payerName ?? "Same as primary contact"}
              </p>
            )}
            </Card>
          </div>
        </div>
  );
}
