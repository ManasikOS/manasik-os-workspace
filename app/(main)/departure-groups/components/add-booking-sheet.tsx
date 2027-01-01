"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import {
  groupBookingSchema,
  MAX_BOOKING_TRAVELLERS,
  toDepartureGroupFieldErrors,
  type DepartureGroupFieldErrors,
} from "@/lib/validations/departure-groups";
import { Loader2, TriangleAlert, Users } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { useDiscardGuard } from "@/components/shared/discard-guard";
import { focusFirstProblem } from "@/lib/focus-first-problem";
import { createGroupBookingAction } from "../actions";
import { bookingIntake } from "../booking-intake";
import type {
  BookingStatus,
  DepartureGroupListItem,
  DepartureGroupPricing,
  RoomType,
} from "../types";
import { ROOM_TYPE_LABELS, formatExactCurrency } from "../utils";
import { TONE_CLASS } from "@/lib/ui/tone";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { Card } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { ButtonGroup } from "@/components/ui/button-group";
import { SelectMenu as Picker } from "@/components/shared/form-field";
import SectionHeading from "@/components/shared/section-heading";
import {
  CURRENCY_LABELS,
  CURRENT_CURRENCY,
} from "@/lib/data/suppliers/suppliers-copy";
import { UI_FEEDBACK, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface AddBookingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: DepartureGroupListItem;
  pricing: DepartureGroupPricing;
  /** Bookings already on the group — used to prefill the next reference. */
  existingBookingCount: number;
  role: StaffRole;
}

const OCCUPANCIES: RoomType[] = ["QUAD", "TRIPLE", "DOUBLE", "SINGLE"];

const BOOKING_STATUS_CHOICES: {
  value: BookingStatus;
  label: string;
  hint: string;
}[] = [
  {
    value: "HELD",
    label: "Held",
    hint: "Reserves seats temporarily until the hold expires.",
  },
  {
    value: "DEPOSIT_PENDING",
    label: "Deposit Pending",
    hint: "Confirms seats while the deposit is collected.",
  },
  {
    value: "CONFIRMED",
    label: "Confirmed",
    hint: "Books the seats outright.",
  },
  {
    value: "WAITLIST",
    label: "Waitlist",
    hint: "Queues the party without taking a seat.",
  },
];

type TravellerType = "ADULT" | "CHILD" | "INFANT";

const TRAVELLER_TYPE_LABELS: Record<TravellerType, string> = {
  ADULT: "Adult",
  CHILD: "Child",
  INFANT: "Infant",
};
const TRAVELLER_TYPE_CHOICES: TravellerType[] = ["ADULT", "CHILD", "INFANT"];

interface FormState {
  primaryContactName: string;
  primaryContactPhoneCode: string;
  primaryContactPhoneNumber: string;

  primaryContactPassportNumber: string;
  primaryContactTravellerType: TravellerType;
  travellerCount: string;
  roomOccupancyPreference: RoomType;
  bookingStatus: BookingStatus;
  packagePricePerPerson: string;
  amountPaid: string;
}

interface AdditionalTraveller {
  fullName: string;
  passportNumber: string;
  phone: string;
  travellerType: TravellerType;
}

/**
 * Creates a booking (and its pilgrim records) against a live group. The seat
 * maths and price default come from the group's own current pricing, so what the
 * operator sees here is what the group will actually record.
 */
const AddBookingSheet = ({
  open,
  onOpenChange,
  group,
  pricing,
  existingBookingCount,
  role,
}: AddBookingSheetProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const [errors, setErrors] = useState<DepartureGroupFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  // Details for travellers 2..N. Traveller 1 is the primary contact above.
  const [additional, setAdditional] = useState<AdditionalTraveller[]>([]);
  /** Whether the operator has tried to submit — gates showing per-row errors. */
  const [submitted, setSubmitted] = useState(false);

  const priceByOccupancy = useMemo(
    () =>
      ({
        QUAD: pricing.quadPrice,
        TRIPLE: pricing.triplePrice,
        DOUBLE: pricing.doublePrice,
        SINGLE: pricing.singlePrice,
        OTHER: pricing.quadPrice,
      }) as Record<RoomType, number | null>,
    [pricing],
  );

  const defaultPrice = String(priceByOccupancy.QUAD ?? 0);

  /**
   * The group's child/infant rates from its own pricing sheet — falling back
   * to the booking's own per-person rate when a rate hasn't been set on the
   * group, so choosing "Child" never silently drops a traveller's price to
   * zero.
   */
  const priceByTravellerType = (
    adultPrice: number,
  ): Record<TravellerType, number> => ({
    ADULT: adultPrice,
    CHILD: pricing.childPrice ?? adultPrice,
    INFANT: pricing.infantPrice ?? adultPrice,
  });

  // Money is what confirms a booking, and nothing is paid yet, so it starts as
  // deposit pending. Typing an amount received moves it to confirmed.
  const intake = bookingIntake(group);
  const startingStatus: BookingStatus =
    intake.kind === "waitlist" ? "WAITLIST" : "DEPOSIT_PENDING";
  // Nothing is counted as paid until someone types what was actually received.
  const startingAmountPaid = "0";

  const [form, setForm] = useState<FormState>({
    primaryContactName: "",
    primaryContactPhoneCode: "+94",
    primaryContactPhoneNumber: "",
    primaryContactPassportNumber: "",
    primaryContactTravellerType: "ADULT",
    travellerCount: "1",
    roomOccupancyPreference: "QUAD",
    bookingStatus: startingStatus,
    packagePricePerPerson: defaultPrice,
    amountPaid: startingAmountPaid,
  });

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  /**
   * Keeps the status in step with the money: a payment confirms a deposit
   * pending booking, and clearing it takes that back. A hold or waitlist place
   * is a deliberate choice and is left alone.
   */
  const setAmountPaid = (value: string) => {
    setField("amountPaid", value);
    const paid = Number(value) > 0;
    setForm((prev) => {
      const from = paid ? "DEPOSIT_PENDING" : "CONFIRMED";
      const to = paid ? "CONFIRMED" : "DEPOSIT_PENDING";
      return prev.bookingStatus === from ? { ...prev, bookingStatus: to } : prev;
    });
  };

  /**
   * Keeps the additional-traveller rows in step with the traveller count. Row
   * count is always `count - 1` (traveller 1 is the primary contact), and
   * existing entries are preserved when the count grows or shrinks.
   */
  const setTravellerCount = (value: string) => {
    setField("travellerCount", value);
    const count = Math.max(0, Math.floor(Number(value) || 0));
    // Capped so a mistyped count cannot render thousands of rows. The schema
    // still rejects the count itself.
    const needed = Math.max(Math.min(count, MAX_BOOKING_TRAVELLERS) - 1, 0);
    setAdditional((prev) => {
      if (prev.length === needed) return prev;
      if (prev.length < needed) {
        return [
          ...prev,
          ...Array.from({ length: needed - prev.length }, () => ({
            fullName: "",
            passportNumber: "",
            phone: "",
            travellerType: "ADULT" as TravellerType,
          })),
        ];
      }
      return prev.slice(0, needed);
    });
  };

  const updateTraveller = (
    index: number,
    key: "fullName" | "passportNumber" | "phone",
    value: string,
  ) => {
    setAdditional((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
  };

  const setTravellerType = (index: number, type: TravellerType) => {
    setAdditional((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, travellerType: type } : row,
      ),
    );
  };

  const reset = () => {
    setErrors({});
    setFormError(null);
    setSubmitted(false);
    setAdditional([]);
    setForm({
      primaryContactName: "",
      primaryContactPhoneCode: "+94",
      primaryContactPhoneNumber: "",
      primaryContactPassportNumber: "",
      primaryContactTravellerType: "ADULT",
      travellerCount: "1",
      roomOccupancyPreference: "QUAD",
      bookingStatus: startingStatus,
      packagePricePerPerson: defaultPrice,
      amountPaid: startingAmountPaid,
    });
  };

  // Only what someone typed or chose counts, so a price refreshing underneath
  // never asks to discard an untouched form.
  const isDirty =
    open &&
    (form.primaryContactName !== "" ||
      form.primaryContactPhoneNumber !== "" ||
      form.primaryContactPassportNumber !== "" ||
      form.travellerCount !== "1" ||
      form.amountPaid !== startingAmountPaid ||
      form.roomOccupancyPreference !== "QUAD" ||
      additional.length > 0);

  const close = () => {
    onOpenChange(false);
    reset();
  };
  const { attempt, prompt } = useDiscardGuard({ isDirty, onDiscard: close });
  const dismiss = () => {
    // A save in flight cannot be dismissed; its outcome has to be seen.
    if (!isPending) attempt();
  };

  const bodyRef = useRef<HTMLDivElement>(null);
  const [refusals, setRefusals] = useState(0);
  useEffect(() => {
    if (refusals > 0) {
      focusFirstProblem(bodyRef.current, '[data-problem], [role="alert"]');
    }
  }, [refusals]);

  // The sheet stays mounted once opened, so re-seed on each open to pick up
  // group pricing and sales status edited since.
  useResetOnOpen(open, group.id, reset);

  /** Selecting an occupancy re-prices the booking to that tier's current rate. */
  const chooseOccupancy = (occupancy: RoomType) => {
    const price = priceByOccupancy[occupancy];
    setForm((prev) => ({
      ...prev,
      roomOccupancyPreference: occupancy,
      packagePricePerPerson:
        price !== null && price !== undefined
          ? String(price)
          : prev.packagePricePerPerson,
    }));
  };

  const travellerCount = Math.max(
    0,
    Math.floor(Number(form.travellerCount) || 0),
  );
  const pricePerPerson = Math.max(0, Number(form.packagePricePerPerson) || 0);
  const amountPaid = Math.max(0, Number(form.amountPaid) || 0);
  const ratesByType = priceByTravellerType(pricePerPerson);
  // Summed per-traveller rather than `pricePerPerson × travellerCount` — a
  // child or infant on the booking is charged the group's own child/infant
  // rate, not the adult per-person price.
  const totalValue =
    ratesByType[form.primaryContactTravellerType] +
    additional.reduce((sum, row) => sum + ratesByType[row.travellerType], 0);
  const outstanding = Math.max(totalValue - amountPaid, 0);

  const consumesSeats =
    form.bookingStatus !== "WAITLIST" && form.bookingStatus !== "CANCELLED";
  const exceedsCapacity =
    consumesSeats && travellerCount > group.availableSeats;

  const generatedReference = `${group.groupCode}-BK${String(
    existingBookingCount + 1,
  ).padStart(3, "0")}`;

  const fieldError = (key: string) => errors[key]?.[0];

  // Per-row validity for travellers 2..N — a name is required for each.
  const additionalErrors = additional.map((row) =>
    row.fullName.trim().length >= 2 ? null : "Enter this traveller's name.",
  );
  const hasTravellerErrors = additionalErrors.some(Boolean);

  // Gate the submit button — every required field must be filled.
  const isFormComplete =
    form.primaryContactName.trim().length >= 2 &&
    form.primaryContactPhoneNumber.trim().length >= 1 &&
    travellerCount >= 1 &&
    pricePerPerson > 0 &&
    !hasTravellerErrors;

  // What the greyed submit button says when it is pointed at.
  const missing = [
    form.primaryContactName.trim().length < 2 && "the contact's name",
    form.primaryContactPhoneNumber.trim().length < 1 && "a phone number",
    pricePerPerson <= 0 && "a price per person",
    hasTravellerErrors && "every traveller's name",
  ].filter(Boolean);
  const blockedReason =
    intake.kind === "closed"
      ? intake.reason
      : exceedsCapacity
        ? "The party is larger than the seats left."
        : isFormComplete
          ? undefined
          : td("stillNeeded", { items: missing.map((item) => say(String(item))).join(", ") });

  /**
   * Full traveller list: primary contact first, then the additional rows.
   * `pricePerPerson` is only sent as a per-traveller override for a
   * Child/Infant — an all-adult booking keeps relying on the booking's own
   * uniform rate exactly as before.
   */
  const buildTravellers = () => [
    {
      fullName: form.primaryContactName.trim(),
      phone:
        form.primaryContactPhoneCode + form.primaryContactPhoneNumber ||
        undefined,
      passportNumber: form.primaryContactPassportNumber.trim() || undefined,
      pricePerPerson:
        form.primaryContactTravellerType === "ADULT"
          ? undefined
          : ratesByType[form.primaryContactTravellerType],
    },
    ...additional.map((row) => ({
      fullName: row.fullName.trim(),
      phone: row.phone.trim() || undefined,
      passportNumber: row.passportNumber.trim() || undefined,
      pricePerPerson:
        row.travellerType === "ADULT"
          ? undefined
          : ratesByType[row.travellerType],
    })),
  ];

  const submit = () => {
    setSubmitted(true);
    setFormError(null);
    const refuse = () => setRefusals((count) => count + 1);

    if (hasTravellerErrors) {
      setFormError(say("Enter a name for every traveller."));
      refuse();
      return;
    }

    const payload = {
      departureGroupId: group.id,
      bookingReference: generatedReference,
      bookingStatus: form.bookingStatus,
      primaryContactName: form.primaryContactName,
      primaryContactPhone:
        form.primaryContactPhoneCode + form.primaryContactPhoneNumber,
      travellerCount,
      roomOccupancyPreference: form.roomOccupancyPreference,
      packagePricePerPerson: pricePerPerson,
      amountPaid,
      travellers: buildTravellers(),
    };

    const parsed = groupBookingSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(toDepartureGroupFieldErrors(parsed.error));
      setFormError(say("Check the highlighted fields and try again."));
      refuse();
      return;
    }

    if (exceedsCapacity) {
      setFormError(
        group.waitlistEnabled
          ? td("reduceOrWaitlist", { count: group.availableSeats })
          : td("noWaitlist", { count: group.availableSeats }),
      );
      return;
    }

    startTransition(async () => {
      const result = await createGroupBookingAction(payload);
      if (!result.ok) {
        setFormError(result.error);
        if (result.fieldErrors) setErrors(result.fieldErrors);
        refuse();
        return;
      }

      toast.add({
        title: say("Booking added"),
        description: td("travellersAdded", { reference: result.bookingReference, count: result.travellerCount, group: group.groupName }),
      });
      onOpenChange(false);
      reset();
    });
  };

  const seatsAfter = consumesSeats
    ? Math.max(group.availableSeats - travellerCount, 0)
    : group.availableSeats;

  return (
    <Sheet guardTyping={false}
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : dismiss())}
    >
      <SheetContent
        side="right"
        className="data-[side=right]:sm:max-w-lg w-full p-0 gap-0"
      >
        <SheetHeader>
          <SheetTitle className="pr-8 text-xl">{say("Add Booking")}</SheetTitle>
          <SheetDescription className="mt-1">
            {say("Create a booking on")}{" "}{group.groupName}{say(". Pilgrim records, the document checklist and payment state are generated automatically.")}
          </SheetDescription>
          <div className={`${UI_ROW.default} ${UI_TEXT.meta} mt-3`}>
            <Users className={UI_ICON.sm} />
            <span className="tabular-nums text-foreground">
              {group.availableSeats}
            </span>{" "}
            {say("of")}{" "}{group.capacity} {group.capacity === 1 ? say("seat") : "seats"}{" "}{say("available")}
          </div>
        </SheetHeader>

        {prompt}
        <div ref={bodyRef} className={`${UI_STACK.card} flex-1 overflow-y-auto custom-scroll px-4 py-4`}>
          {intake.kind !== "open" && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2 rounded-sm px-3 py-2 text-xs",
                TONE_CLASS.warning,
              )}
            >
              <TriangleAlert className={UI_ICON.lead} />
              <span>{intake.reason}</span>
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <SectionHeading
                title={say("Lead traveller")}
                description={say("The booking's primary contact, counted as traveller 1.")}
              />
            </div>

            <div className="col-span-2">
              <Field
                label={say("Full Name")}
                required
                error={fieldError("primaryContactName")}
              >
                <InputGroupInput
                  value={form.primaryContactName}
                  onChange={(e) =>
                    setField("primaryContactName", e.target.value)
                  }
                  placeholder={say("Eg. Mohamed Afras")}
                />
              </Field>
            </div>
            <Field
              label={say("Phone")}
              required
              error={fieldError("primaryContactPhone")}
            >
              <ButtonGroup orientation={"horizontal"} className="w-full">
                <InputGroupInput
                  value={form.primaryContactPhoneCode}
                  onChange={(e) =>
                    setField("primaryContactPhoneCode", e.target.value)
                  }
                  placeholder="+94"
                  className="flex-1"
                />
                <InputGroupInput
                  value={form.primaryContactPhoneNumber}
                  onChange={(e) =>
                    setField("primaryContactPhoneNumber", e.target.value)
                  }
                  placeholder="77 123 4567"
                  className="flex-4"
                />
              </ButtonGroup>
            </Field>

            <Field label={say("Passport Number")}>
              <InputGroupInput
                value={form.primaryContactPassportNumber}
                onChange={(e) =>
                  setField("primaryContactPassportNumber", e.target.value)
                }
                placeholder="N1234567"
                className="tabular-nums"
              />
            </Field>

            <SelectMenu
              label={say("Traveller Type")}
              value={form.primaryContactTravellerType}
              options={TRAVELLER_TYPE_CHOICES.map((type) => ({
                value: type,
                label: td("typeRate", { type: say(TRAVELLER_TYPE_LABELS[type]), rate: type !== "ADULT" ? ` — ${formatExactCurrency(ratesByType[type], pricing.currency)}` : "" }),
              }))}
              onChange={(value) =>
                setField("primaryContactTravellerType", value as TravellerType)
              }
            />

            <Field
              label={say("Travellers")}
              required
              error={fieldError("travellerCount")}
            >
              <InputGroupInput
                type="number"
                inputMode="numeric"
                min={1}
                value={form.travellerCount}
                onChange={(e) => setTravellerCount(e.target.value)}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                className="tabular-nums"
              />
            </Field>

            <SelectMenu
              label={say("Room Occupancy")}
              value={form.roomOccupancyPreference}
              options={OCCUPANCIES.map((occupancy) => ({
                value: occupancy,
                label: say(ROOM_TYPE_LABELS[occupancy]),
              }))}
              onChange={(value) => chooseOccupancy(value as RoomType)}
            />

            <SelectMenu
              label={say("Booking Status")}
              value={form.bookingStatus}
              options={BOOKING_STATUS_CHOICES.filter(
                (choice) =>
                  intake.kind === "waitlist"
                    ? choice.value === "WAITLIST"
                    : can.recordPayments ||
                      choice.value === "HELD" ||
                      choice.value === "DEPOSIT_PENDING" ||
                      choice.value === "WAITLIST",
              ).map((choice) => ({
                value: choice.value,
                label: choice.label,
              }))}
              onChange={(value) =>
                setField("bookingStatus", value as BookingStatus)
              }
            />

            <Field
              label={say("Package Price / Person")}
              error={fieldError("packagePricePerPerson")}
              hint={
                can.overrideCapacityAndPrice
                  ? say("From the group's current price — editable.")
                  : say("From the group's current price.")
              }
            >
              <ButtonGroup className="w-full items-center">
                <InputGroupInput
                  value={CURRENT_CURRENCY}
                  readOnly
                  className="flex-1"
                />
                <CurrencyInput
                  inputMode="numeric"
                  min={0}
                  value={parseInt(form.packagePricePerPerson)}
                  onValueChange={(val) =>
                    setField("packagePricePerPerson", String(val))
                  }
                  disabled={!can.overrideCapacityAndPrice}
                  className="tabular-nums flex-6"
                />
              </ButtonGroup>
            </Field>

            <Field
              label={say("Amount Paid (deposit)")}
              className="col-span-2"
              error={fieldError("amountPaid")}
              hint={
                !can.recordPayments
                  ? say("Finance records payments. Create the booking without one.")
                  : pricing.advanceDeposit
                    ? td("advanceDepositIs", { amount: formatExactCurrency(pricing.advanceDeposit, pricing.currency) })
                    : undefined
              }
            >
              <ButtonGroup className="w-full items-center">
                <InputGroupInput
                  value={CURRENT_CURRENCY}
                  readOnly
                  className="flex-1"
                />
                <CurrencyInput
                  inputMode="numeric"
                  min={0}
                  value={parseInt(form.amountPaid)}
                  onValueChange={(val) => setAmountPaid(String(val))}
                  disabled={!can.recordPayments}
                  className="tabular-nums flex-6"
                />
              </ButtonGroup>
            </Field>
          </div>

          {/* Per-traveller details for travellers 2..N */}
          {additional.length > 0 && (
            <>
              <div className={`${UI_STACK.card} mt-2`}>
                <SectionHeading
                  title={say("Additional travellers")}
                  description={say("Enter each traveller's details. Passport can be added now or later.")}
                />

                {additional.map((row, index) => (
                  <Card
                    key={index}
                    className={`${UI_STACK.md} rounded-sm p-4`}
                  >
                    <p className={UI_TEXT.emphasis}>
                      {say("Traveller")}{" "}{index + 2}
                    </p>
                    <Field
                      label={say("Full Name")}
                      required
                      error={
                        submitted
                          ? (additionalErrors[index] ?? undefined)
                          : undefined
                      }
                    >
                      <InputGroupInput
                        value={row.fullName}
                        onChange={(e) =>
                          updateTraveller(index, "fullName", e.target.value)
                        }
                        placeholder={say("Traveller full name")}
                      />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={say("Passport Number")}>
                        <InputGroupInput
                          value={row.passportNumber}
                          onChange={(e) =>
                            updateTraveller(
                              index,
                              "passportNumber",
                              e.target.value,
                            )
                          }
                          placeholder="N1234567"
                          className="tabular-nums"
                        />
                      </Field>
                      <Field label={say("Phone")}>
                        <InputGroupInput
                          value={row.phone}
                          onChange={(e) =>
                            updateTraveller(index, "phone", e.target.value)
                          }
                          placeholder="+94 77 000 0000"
                        />
                      </Field>
                      <SelectMenu
                        label={say("Traveller Type")}
                        value={row.travellerType}
                        options={TRAVELLER_TYPE_CHOICES.map((type) => ({
                          value: type,
                          label: td("typeRate", { type: say(TRAVELLER_TYPE_LABELS[type]), rate: type !== "ADULT" ? ` — ${formatExactCurrency(ratesByType[type], pricing.currency)}` : "" }),
                        }))}
                        onChange={(value) =>
                          setTravellerType(index, value as TravellerType)
                        }
                      />
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}

          {/* Live summary */}
          <div className={`${UI_PANEL.summary} ${UI_STACK.sm} shrink-0`}>
            <SummaryRow
              label={say("Booking reference")}
              value={generatedReference}
              mono
            />
            <SummaryRow
              label={say("Total booking value")}
              value={formatExactCurrency(totalValue, pricing.currency)}
              mono
            />
            <SummaryRow
              label={say("Amount paid")}
              value={formatExactCurrency(amountPaid, pricing.currency)}
              mono
            />
            <SummaryRow
              label={say("Outstanding balance")}
              value={formatExactCurrency(outstanding, pricing.currency)}
              mono
            />
            <SummaryRow
              label={consumesSeats ? say("Seats left after booking") : say("Seats left")}
              value={
                consumesSeats
                  ? `${seatsAfter} of ${group.capacity}`
                  : `${group.availableSeats} (waitlisted — no seat taken)`
              }
              mono
            />
          </div>

          {exceedsCapacity && (
            <div
              className={cn(
                "flex items-start gap-2 rounded-sm px-3 py-2 text-xs",
                TONE_CLASS.warning,
              )}
            >
              <TriangleAlert className={UI_ICON.lead} />
              <span>
                {say("This party is larger than the")}{" "}{group.availableSeats}{" "}{say("seat")}
                {group.availableSeats === 1 ? "" : "s"}{" "}{say("left.")}{" "}
                {group.waitlistEnabled
                  ? say("Set the status to Waitlist, or reduce the party size.")
                  : say("Reduce the party size — the waitlist is disabled.")}
              </span>
            </div>
          )}

          {formError && !exceedsCapacity && (
            <div role="alert" className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <SheetFooter>
          <Button variant="ghost" disabled={isPending} onClick={dismiss}>
            {say("Cancel")}
          </Button>
          <Button
            disabled={isPending}
            disabledReason={isPending ? undefined : blockedReason}
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {say(intake.label)}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

function Field({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={UI_STACK.field} data-problem={error ? "" : undefined}>
      <InputGroup className={cn("text-start items-start", className)}>
        <InputGroupAddon align={"block-start"}>
          <InputGroupText>
            {" "}
            {label}
            {required && <span className="text-destructive"> *</span>}
          </InputGroupText>
        </InputGroupAddon>
        {children}
      </InputGroup>
      {error ? (
        <span className={UI_TEXT.errorCaption}>{error}</span>
      ) : hint ? (
        <span className={UI_TEXT.caption}>{hint}</span>
      ) : null}
    </div>
  );
}

/** The labelled form of the shared picker, used across the booking dialogs. */
export function SelectMenu({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <InputGroup>
      <InputGroupAddon align="block-start">
        <InputGroupText>{label}</InputGroupText>
      </InputGroupAddon>
      <Picker value={value} options={options} onChange={onChange} label={label} />
    </InputGroup>
  );
}

function SummaryRow({
  label,
  value,
  mono,
  tone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: string;
}) {
  return (
    <div className={UI_ROW.split}>
      <span className={UI_TEXT.meta}>{label}</span>
      <span
        className={cn(mono ? UI_TEXT.figure : UI_TEXT.body, tone)}
      >
        {value}
      </span>
    </div>
  );
}

export default AddBookingSheet;
