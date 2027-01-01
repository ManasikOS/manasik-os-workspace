"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { DetailSection, Field, FieldGrid } from "@/components/shared/detail-field";
import { useState } from "react";

import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { Button } from "@/components/ui/button";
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
import { UI_STACK, UI_TEXT, UI_ICON } from "@/design-tokens";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type {
  BookingCampaignAttribution,
  CampaignOption,
} from "@/lib/data/marketing/campaigns-repository";
import type { AttributionType } from "@/lib/types/campaigns";
import { TONE_TEXT } from "@/lib/ui/tone";

import { setBookingCampaignAction } from "@/app/(main)/campaigns/actions";
import { setBookingPayerAction } from "@/app/(main)/departure-groups/actions";
import type { DepartureGroupBooking, DepartureGroupListItem } from "@/app/(main)/departure-groups/types";
import {
  ROOM_TYPE_LABELS,
  formatDate,
  formatDateTime,
  formatExactCurrency,
} from "@/app/(main)/departure-groups/utils";
import { CircleCheck, DollarSign, Wallet } from "lucide-react";

const ATTRIBUTION_LABELS: Record<AttributionType, string> = {
  DIRECT: "Direct",
  ASSISTED: "Assisted",
  UNKNOWN: "Unknown",
};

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
  const locale = useLocale();
  const td = useTranslations("bookings");
  const say = useDataLabel();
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
      toast.add({ title: result.error ?? say("Could not update the payer") });
      return;
    }
    toast.add({ title: say("Payer updated") });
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
      toast.add({ title: result.error ?? say("Could not update attribution") });
      return;
    }
    onChanged();
  };

  return (
    <div className={UI_STACK.page}>
      {can.viewFinance && (
        <KpiRow columns={3}>
          <KpiCard
            icon={<DollarSign className={UI_ICON.mdMuted} />}
            title={say("Total booking value")}
            value={formatExactCurrency(booking.totalBookingValue, currency)}
            desc={td("perTraveller", { amount: formatExactCurrency(booking.packagePricePerPerson, currency) })}
          />
          <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title={say("Paid")} value={formatExactCurrency(booking.amountPaid, currency)} />
          <KpiCard
            icon={<Wallet className={UI_ICON.mdMuted} />}
            title={say("Outstanding")}
            value={formatExactCurrency(booking.outstandingBalance, currency)}
            desc={
              booking.outstandingBalance <= 0 ? (
                <span className={TONE_TEXT.success}>{say("Settled in full")}</span>
              ) : booking.nextDueAt ? (
                <span className={TONE_TEXT.warning}>{td("nextDue", { date: formatDate(booking.nextDueAt, locale) })}</span>
              ) : (
                say("No due date set")
              )
            }
          />
        </KpiRow>
      )}

      <DetailSection title={say("Booking Information")}>
        <FieldGrid>
          <Field label={say("Departure Group")} value={group.groupName} />
          <Field label={say("Travellers")} value={booking.travellerCount} />
          <Field label={say("Room Occupancy")} value={say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference])} />
          <Field label={say("Booked")} value={formatDate(booking.bookedAt, locale)} />
          <Field label={say("Created")} value={formatDate(booking.createdAt, locale)} />
          {isHold && (
            <Field label={say("Seat Hold Expires")} value={formatDateTime(booking.seatHoldExpiresAt, locale)} />
          )}
        </FieldGrid>
      </DetailSection>

      <DetailSection
        title={say("Payer")}
        act={
          can.addBookings && (
            <Button
              size="sm"
              variant="outline_without_border"
              disabled={
                savingPayer ||
                (payerName.trim() === (booking.payerName ?? "") &&
                  payerEmail.trim() === (booking.payerEmail ?? ""))
              }
              onClick={savePayer}
            >
              {savingPayer ? say("Saving…") : say("Save payer")}
            </Button>
          )
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          {say("Who is settling this booking, if different from the primary contact.")}
        </p>
        {can.addBookings ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <InputGroup>
              <InputGroupAddon align="block-start">{say("Name")}</InputGroupAddon>
              <InputGroupInput
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder={booking.primaryContactName}
              />
            </InputGroup>
            <InputGroup>
              <InputGroupAddon align="block-start">{say("Email")}</InputGroupAddon>
              <InputGroupInput
                type="email"
                value={payerEmail}
                onChange={(e) => setPayerEmail(e.target.value)}
                placeholder="payer@example.com"
              />
            </InputGroup>
          </div>
        ) : (
          <FieldGrid>
            <Field label={say("Name")} value={booking.payerName ?? "Same as primary contact"} />
            <Field label={say("Email")} value={booking.payerEmail} />
          </FieldGrid>
        )}
      </DetailSection>

      <DetailSection title={say("Campaign Attribution")}>
        {can.editGroupDetails ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={UI_STACK.field}>
              <span className={UI_TEXT.caption}>{say("Campaign")}</span>
              <Select
                value={campaignId}
                onValueChange={(v) => {
                  const next = v ?? "NONE";
                  setCampaignId(next);
                  saveAttribution(next, attributionType);
                }}
                disabled={savingAttribution}
              >
                <SelectTrigger className="w-full" aria-label={say("Campaign")}>
                  <SelectValue>
                    {campaignOptions.find((c) => c.id === campaignId)?.name ?? say("No campaign")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">{say("No campaign")}</SelectItem>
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
                <span className={UI_TEXT.caption}>{say("Attribution")}</span>
                <Select
                  value={attributionType}
                  onValueChange={(v) => {
                    const next = (v ?? "UNKNOWN") as AttributionType;
                    setAttributionType(next);
                    saveAttribution(campaignId, next);
                  }}
                  disabled={savingAttribution}
                >
                  <SelectTrigger className="w-full" aria-label={say("Attribution")}>
                    <SelectValue>{say(ATTRIBUTION_LABELS[attributionType])}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ATTRIBUTION_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {say(label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        ) : (
          <FieldGrid>
            <Field
              label={say("Campaign")}
              value={
                campaignOptions.find((c) => c.id === campaignAttribution.campaignId)?.name ??
                "No campaign attributed"
              }
            />
          </FieldGrid>
        )}
      </DetailSection>
    </div>
  );
}
