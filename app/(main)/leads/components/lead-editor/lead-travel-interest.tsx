"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Field, SelectMenu } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroupInput } from "@/components/ui/input-group";
import { TONE_BADGE_BORDER, TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { Minus, Plus } from "lucide-react";

import type {
  LeadJourneyType,
  LeadPackageRow,
  LeadRoomPreference,
} from "../../types";
import { formatCurrencyLKR, ROOM_PREFERENCE_LABELS } from "../../utils";
import { SegmentedControl } from "./segmented-control";

interface LeadTravelInterestProps {
  packages: LeadPackageRow[];
  journeyType: LeadJourneyType;
  onJourneyTypeChange: (value: LeadJourneyType) => void;
  interestedIn: string;
  onInterestedInChange: (value: string) => void;
  packageId: string | null;
  onPackageChange: (value: string | null) => void;
  preferredPeriod: string;
  onPreferredPeriodChange: (value: string) => void;
  adults: number;
  onAdultsChange: (value: number) => void;
  childrenCount: number;
  onChildrenChange: (value: number) => void;
  roomPreference: LeadRoomPreference;
  onRoomPreferenceChange: (value: LeadRoomPreference) => void;
  departureCity: string;
  onDepartureCityChange: (value: string) => void;
  budgetRange: string;
  onBudgetRangeChange: (value: string) => void;
  quotaWaitlistInterest: boolean;
  onQuotaWaitlistInterestChange: (value: boolean) => void;
}

const ROOM_PREFERENCE_CHOICES: LeadRoomPreference[] = [
  "QUAD",
  "TRIPLE",
  "DOUBLE",
  "SINGLE",
  "UNDECIDED",
];

export const INTEREST_OPTIONS: Record<LeadJourneyType, string[]> = {
  UMRAH: [
    "Standard Umrah",
    "Ramadan Umrah",
    "School Holiday Umrah",
    "Private Umrah",
    "VIP Umrah",
  ],
  HAJJ: [
    "Hajj 2027",
    "Hajj 2028",
    "VIP Hajj",
    "Shifting Hajj",
    "Non-Shifting Hajj",
  ],
  EARLY_REGISTRATION: [
    "Hajj 2028 Pre-Registration",
    "Hajj 2029 Pre-Registration",
    "Early Bird Umrah 2027",
  ],
};

export const PERIOD_OPTIONS: Record<LeadJourneyType, string[]> = {
  UMRAH: [
    "Nov 2026",
    "Dec 2026 (School Holidays)",
    "Jan 2027",
    "Ramadan 2027 (First 15 Days)",
    "Ramadan 2027 (Last 10 Days)",
    "Full Ramadan 2027",
    "Flexible / Next Group",
  ],
  HAJJ: ["Hajj 2027 (May/Jun 2027)", "Hajj 2028 (May 2028)", "Hajj 2029"],
  EARLY_REGISTRATION: [
    "2027/2028 Season",
    "2028/2029 Season",
    "Any Upcoming Season",
  ],
};

/** First option of each list, so the form and its reset agree on the default. */
export const DEFAULT_INTEREST: Record<LeadJourneyType, string> = {
  UMRAH: INTEREST_OPTIONS.UMRAH[0],
  HAJJ: INTEREST_OPTIONS.HAJJ[0],
  EARLY_REGISTRATION: INTEREST_OPTIONS.EARLY_REGISTRATION[0],
};

export const DEFAULT_PERIOD: Record<LeadJourneyType, string> = {
  UMRAH: PERIOD_OPTIONS.UMRAH[0],
  HAJJ: PERIOD_OPTIONS.HAJJ[0],
  EARLY_REGISTRATION: PERIOD_OPTIONS.EARLY_REGISTRATION[0],
};

const BUDGET_OPTIONS = [
  "Not discussed",
  "Economy (Under LKR 1.5M)",
  "Standard (LKR 1.5M – 3.0M)",
  "Premium (LKR 3.0M – 5.0M)",
  "VIP (LKR 5.0M+)",
  "Custom range",
];

const DEPARTURE_CITIES = [
  "Colombo",
  "Mattala",
  "Kandy (Group Bus Transfer)",
  "Other",
];

const JOURNEY_CHOICES: { value: LeadJourneyType; label: string }[] = [
  { value: "UMRAH", label: "Umrah" },
  { value: "HAJJ", label: "Hajj" },
  { value: "EARLY_REGISTRATION", label: "Early Registration" },
];

const MAX_TRAVELLERS = 60;

const NO_PACKAGE = "NONE";

const toOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

/** A whole number changed with minus and plus buttons. */
function Counter({
  label,
  value,
  unit,
  min,
  onChange,
}: {
  label: string;
  value: number;
  /** Singular and plural, e.g. ["Adult", "Adults"]. */
  unit: [string, string];
  min: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={label}>
      <ButtonGroup className="w-full">
        <Button
          type="button"
          variant="outline_without_border"
          className="h-auto self-stretch px-4"
          aria-label={`Fewer: ${label}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          <Minus />
        </Button>
        <InputGroupInput
          readOnly
          aria-label={label}
          value={`${value} ${value === 1 ? unit[0] : unit[1]}`}
          className="text-center tabular-nums"
        />
        <Button
          type="button"
          variant="outline_without_border"
          className="h-auto self-stretch px-4"
          aria-label={`More: ${label}`}
          disabled={value >= MAX_TRAVELLERS}
          onClick={() => onChange(Math.min(MAX_TRAVELLERS, value + 1))}
        >
          <Plus />
        </Button>
      </ButtonGroup>
    </Field>
  );
}

export default function LeadTravelInterest({
  packages,
  journeyType,
  onJourneyTypeChange,
  interestedIn,
  onInterestedInChange,
  packageId,
  onPackageChange,
  preferredPeriod,
  onPreferredPeriodChange,
  adults,
  onAdultsChange,
  childrenCount,
  onChildrenChange,
  roomPreference,
  onRoomPreferenceChange,
  departureCity,
  onDepartureCityChange,
  budgetRange,
  onBudgetRangeChange,
  quotaWaitlistInterest,
  onQuotaWaitlistInterestChange,
}: LeadTravelInterestProps) {
  const say = useDataLabel();
  // Only packages for the chosen journey; an Early Registration enquiry sees
  // the pre-registration lines rather than every package in the catalogue.
  const availablePackages = packages.filter(
    (entry) => entry.journey_type === journeyType,
  );
  const selectedPackage = availablePackages.find((entry) => entry.id === packageId);

  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <div className="@lg:col-span-2">
        <SegmentedControl
          label={say("Journey type")}
          required
          value={journeyType}
          options={JOURNEY_CHOICES}
          onChange={onJourneyTypeChange}
        />
      </div>

      <Field label={say("Interested in")} required>
        <SelectMenu
          label={say("Interested in")}
          value={interestedIn}
          options={toOptions(INTEREST_OPTIONS[journeyType])}
          onChange={onInterestedInChange}
        />
      </Field>

      <Field label={say("Preferred period / group")}>
        <SelectMenu
          label={say("Preferred period or group")}
          value={preferredPeriod}
          options={toOptions(PERIOD_OPTIONS[journeyType])}
          onChange={onPreferredPeriodChange}
        />
      </Field>

      <Field
        label={say("Desired package")}
        hint={say("Drives the estimated value.")}
        className="@lg:col-span-2"
      >
        <SelectMenu
          label={say("Desired package")}
          value={selectedPackage?.id ?? NO_PACKAGE}
          options={[
            { value: NO_PACKAGE, label: "Not decided (custom proposal)" },
            ...availablePackages.map((entry) => ({
              value: entry.id,
              label: `${entry.name} — ${formatCurrencyLKR(entry.price_per_person_lkr)}/pax`,
            })),
          ]}
          onChange={(value) => onPackageChange(value === NO_PACKAGE ? null : value)}
        />
      </Field>

      <Field label={say("Room preference")}>
        <SelectMenu
          label={say("Room preference")}
          value={roomPreference}
          options={ROOM_PREFERENCE_CHOICES.map((value) => ({
            value,
            label: ROOM_PREFERENCE_LABELS[value],
          }))}
          onChange={(value) => onRoomPreferenceChange(value as LeadRoomPreference)}
        />
      </Field>

      <Field label={say("Departure city")}>
        <SelectMenu
          label={say("Departure city")}
          value={departureCity}
          options={toOptions(DEPARTURE_CITIES)}
          onChange={onDepartureCityChange}
        />
      </Field>

      <Counter
        label={say("Adult travellers")}
        value={adults}
        unit={["Adult", "Adults"]}
        min={1}
        onChange={onAdultsChange}
      />
      <Counter
        label={say("Children")}
        value={childrenCount}
        unit={["Child", "Children"]}
        min={0}
        onChange={onChildrenChange}
      />

      <Field label={say("Budget range")} className="@lg:col-span-2">
        <SelectMenu
          label={say("Budget range")}
          value={budgetRange}
          options={toOptions(BUDGET_OPTIONS)}
          onChange={onBudgetRangeChange}
        />
      </Field>

      {journeyType === "HAJJ" && (
        <label
          className={cn(
            "flex cursor-pointer select-none items-center gap-2 rounded-sm border px-3 py-2 text-xs font-medium @lg:col-span-2",
            TONE_CLASS.warning,
            TONE_BADGE_BORDER.warning,
          )}
        >
          <Checkbox
            checked={quotaWaitlistInterest}
            onCheckedChange={(value) => onQuotaWaitlistInterestChange(value === true)}
          />
          <span>{say("Interested in Hajj official quota / waiting list registration")}</span>
        </label>
      )}
    </div>
  );
}
