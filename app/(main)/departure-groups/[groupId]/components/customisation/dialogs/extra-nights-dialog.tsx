"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import React, { useState } from "react";

import type {
  AccommodationCity,
  DepartureGroupAccommodation,
  DepartureGroupManifestRow,
} from "../../../../types";
import {
  DeviationCommonFields,
  DeviationFormFooter,
  deviationConsequence,
  deviationFieldsCls,
  deviationGrid2Cls,
  deviationGrid3Cls,
  useDeviationCommonFields,
  useDeviationSubmit,
} from "./common";
import { SelectMenu } from "@/app/(main)/departure-groups/components/add-booking-sheet";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { DatePicker } from "@/components/shared/date-time-picker";

interface ExtraNightsDialogProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  accommodations: DepartureGroupAccommodation[];
  open: boolean;
  onClose: () => void;
  /** Render only the fields + footer, without an own Dialog wrapper, for use inside a master dialog. */
  embedded?: boolean;
}

const CITIES: AccommodationCity[] = [
  "MAKKAH",
  "MADINAH",
  "MINA",
  "ARAFAT",
  "OTHER",
];

const ExtraNightsDialog = ({
  row,
  departureGroupId,
  accommodations,
  open,
  onClose,
  embedded = false,
}: ExtraNightsDialogProps) => {
  const say = useDataLabel();
  const [city, setCity] = useState<AccommodationCity>("MAKKAH");
  const [nights, setNights] = useState("1");
  const [side, setSide] = useState<"BEFORE" | "AFTER">("AFTER");
  const [accommodationId, setAccommodationId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");

  const common = useDeviationCommonFields({
    blocksDeparture: true,
    addCharge: true,
  });

  useResetOnOpen(open, row?.id ?? "", () => {
    setCity("MAKKAH");
    setNights("1");
    setSide("AFTER");
    setAccommodationId("");
    setCheckIn("");
    setCheckOut("");
    common.reset();
  });

  const nightsNum = Number(nights);
  const detail =
    city && nightsNum >= 1
      ? {
          kind: "EXTRA_NIGHTS" as const,
          accommodationId: accommodationId || null,
          city,
          nights: nightsNum,
          side,
          ...(checkIn ? { checkInDate: checkIn } : {}),
          ...(checkOut ? { checkOutDate: checkOut } : {}),
        }
      : null;

  const autoSummary = detail
    ? `${detail.nights} extra night${detail.nights === 1 ? "" : "s"} in ${detail.city.charAt(0)}${detail.city.slice(1).toLowerCase()} · ${detail.side.toLowerCase()} group dates`
    : "";

  const { submit, isPending } = useDeviationSubmit({
    pilgrim: row,
    departureGroupId,
    deviationType: "EXTRA_NIGHTS",
    suggestedChargeType: "EXTRA_NIGHTS",
    onClose,
  });

  if (!row) return null;

  const body = (
    <>
      <div className={deviationFieldsCls}>
        <div className={deviationGrid3Cls}>
          <SelectMenu
            label={say("City")}
            onChange={(e) => setCity(e as AccommodationCity)}
            options={CITIES.map((e) => ({
              label: e.charAt(0) + e.slice(1).toLowerCase(),
              value: e,
            }))}
            value={city}
          />

          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("Nights")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              type="number"
              min={1}
              placeholder={say("Nights")}
              value={nights}
              className="tabular-nums"
              onChange={(e) => setNights(e.target.value)}
            />
          </InputGroup>
          <SelectMenu
            label={say("Side")}
            onChange={(e) => setSide(e.split(" ")[0] as "BEFORE" | "AFTER")}
            options={["BEFORE Group", "AFTER Group"].map((e) => ({
              label: e.charAt(0) + e.slice(1).toLowerCase(),
              value: e.split(" ")[0],
            }))}
            value={side}
          />
        </div>
        {accommodations.length > 0 && (
          <SelectMenu
            label={say("Accommodation")}
            onChange={(e) => setAccommodationId(e)}
            options={accommodations.map((e) => ({
              label: e.hotelName + " - " + e.city,
              value: e.id,
            }))}
            value={accommodationId}
          />
        )}
        <div className={deviationGrid2Cls}>
          <DatePicker
            label="Check-in"
            onChange={(e) => setCheckIn(e)}
            value={checkIn}
            placeholder={say("Select Check-in date")}
          />
          <DatePicker
            label="Check-out"
            onChange={(e) => setCheckOut(e)}
            value={checkOut}
            placeholder={say("Select Check-out date")}
          />
        </div>

        <DeviationCommonFields
          common={common}
          autoSummary={autoSummary}
          chargeQuantity={nightsNum >= 1 ? nightsNum : 1}
          chargeQuantityLabel="nights"
        />
      </div>

      <DeviationFormFooter
        embedded={embedded}
        onClose={onClose}
        onSubmit={() =>
          submit(detail, common, autoSummary, nightsNum >= 1 ? nightsNum : 1)
        }
        disabled={!detail || isPending}
        isPending={isPending}
        consequence={deviationConsequence(row, common, autoSummary, nightsNum >= 1 ? nightsNum : 1)}
      />
    </>
  );

  if (embedded) return body;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg! flex! max-h-[85vh] flex-col! overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>{say("Extra Nights")}</DialogTitle>
          <DialogDescription>{row.fullName}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
};

export default ExtraNightsDialog;
