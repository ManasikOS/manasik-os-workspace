"use client";

import React from "react";
import { Bus, Check, CheckCircle2, Plus, Trash2, XCircle, type LucideIcon } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import { PackageFormData, TransportRequirement } from "../types";
import type { PackageFieldErrors } from "../schemas";
import { ButtonGroup } from "@/components/ui/button-group";
import { cn } from "@/lib/utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import {
  Field,
  FieldLabel,
  parseCount,
  RowActions,
  SelectField,
  TextAreaField,
  TextField,
  useListEditor,
} from "./shared";

interface StepServiceStandardsProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

const ALL_PRESET_SERVICES = [
  "Return air ticket",
  "Visa support / processing",
  "Travel / medical insurance",
  "Makkah accommodation",
  "Madinah accommodation",
  "Airport transfer",
  "Makkah ↔ Madinah intercity transport",
  "Local / ziyarah transport",
  "Meals / catering",
  "Guided ziyarah tours",
  "Religious guide / Mutawwif support",
  "Zamzam allocation",
  "Welcome kit / Ihram kit",
  "SIM / eSIM",
  "Laundry",
  "Other custom service",
];

const HOTEL_STANDARDS = ["Economy", "3-star", "4-star", "5-star", "Custom"];
const MEAL_PLANS = ["Room Only", "Breakfast", "Half Board", "Full Board"];
const HARAM_DISTANCES = ["Within 250m", "Within 500m", "Within 1km", "Other"];
const VEHICLE_STANDARDS = ["Bus", "Private Car", "Train", "Other"] as const;

/** The two cities share one layout; only the form keys and wording differ. */
const ACCOMMODATION_CITIES = [
  {
    id: "makkah",
    title: "Makkah accommodation",
    wordingPlaceholder:
      "e.g. 4-star accommodation near Masjid al-Haram or similar",
    standardKey: "makkahAccommodationStandard",
    nightsKey: "makkahNights",
    wordingKey: "makkahCustomerWording",
    distanceKey: "makkahTargetDistance",
    mealKey: "makkahMealPlan",
    guaranteeKey: "makkahExactHotelGuarantee",
    hotelKey: "makkahHotel",
    displayKey: "makkahExactDisplayName",
  },
  {
    id: "madinah",
    title: "Madinah accommodation",
    wordingPlaceholder:
      "e.g. 4-star accommodation near Prophet's Mosque or similar",
    standardKey: "madinahAccommodationStandard",
    nightsKey: "madinahNights",
    wordingKey: "madinahCustomerWording",
    distanceKey: "madinahTargetDistance",
    mealKey: "madinahMealPlan",
    guaranteeKey: "madinahExactHotelGuarantee",
    hotelKey: "madinahHotel",
    displayKey: "madinahExactDisplayName",
  },
] as const;

/** The customer-facing inclusions or exclusions: a box to add one, then one card per entry. */
function StringListSection({
  title,
  description,
  noun,
  placeholder,
  draft,
  onDraftChange,
  onAdd,
  items,
  onRemove,
  error,
  Icon,
  iconClassName,
  textClassName,
}: {
  title: string;
  description: string;
  noun: "inclusion" | "exclusion";
  placeholder: string;
  draft: string;
  onDraftChange: (value: string) => void;
  onAdd: () => void;
  items: string[];
  onRemove: (index: number) => void;
  error: string | undefined;
  Icon: LucideIcon;
  iconClassName: string;
  textClassName?: string;
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <InputGroup>
          <FieldLabel label={`Add custom ${noun}`} />
          <ButtonGroup className="w-full items-center">
            <InputGroupInput
              aria-label={`Add custom ${noun}`}
              maxLength={PACKAGE_LIMITS.listItemText}
              placeholder={placeholder}
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onAdd()}
              // Typed but not yet added text is not saved, so leaving the box adds it.
              onBlur={onAdd}
              className="text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="link"
              onClick={onAdd}
              disabled={items.length >= PACKAGE_LIMITS.textListItems}
              className="cursor-pointer text-xs"
            >
              <Plus />
              Add
            </Button>
          </ButtonGroup>
        </InputGroup>

        {error ? <p className="text-xs text-destructive">{error}</p> : null}

        {items.map((item, i) => (
          <Card
            key={`${item}-${i}`}
            size="sm"
            variant="md-shadow"
            className="flex-row items-center justify-between gap-3 px-3 py-2"
          >
            <span className={cn("flex items-center gap-2", textClassName)}>
              <Icon className={cn("size-3.5", iconClassName)} />
              {item}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="min-h-0 px-0 hover:text-destructive"
              aria-label={`Remove ${noun}: ${item}`}
              onClick={() => onRemove(i)}
              disabled={items.length <= 1}
            >
              <Trash2 />
            </Button>
          </Card>
        ))}
      </CardContent>
    </section>
  );
}

export const StepServiceStandards: React.FC<StepServiceStandardsProps> = ({
  formData,
  setFormData,
  fieldErrors = null,
}) => {
  const updateField = <K extends keyof PackageFormData>(
    field: K,
    value: PackageFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Preset Services Checklist Toggle
  const togglePresetService = (service: string) => {
    if (formData.includedServices.includes(service)) {
      updateField(
        "includedServices",
        formData.includedServices.filter((s) => s !== service),
      );
    } else {
      updateField("includedServices", [...formData.includedServices, service]);
    }
  };

  const routes = useListEditor("transportRequirements", setFormData);
  const updateTransportReq = routes.update;

  const addTransportReq = () =>
    routes.add({
      id: `tr-${crypto.randomUUID()}`,
      routeLabel: `Route ${formData.transportRequirements.length + 1}`,
      startLocation: "Location A",
      destination: "Location B",
      required: true,
      vehicleStandard: "Bus",
      vehicleNotes: "Air-conditioned bus",
      state: "Included",
      internalNotes: "",
    } satisfies TransportRequirement);

  // Customer inclusions & exclusions. Reads the latest state, so blur followed by the Add click adds once.
  const addListItem = (
    list: "inclusions" | "exclusions",
    input: "customInclusionInput" | "customExclusionInput",
  ) =>
    setFormData((prev) => {
      const text = prev[input].trim();
      if (!text || prev[list].length >= PACKAGE_LIMITS.textListItems) return prev;
      return { ...prev, [list]: [...prev[list], text], [input]: "" };
    });

  const removeListItem = (list: "inclusions" | "exclusions", index: number) => {
    if (formData[list].length <= 1) return;
    updateField(
      list,
      formData[list].filter((_, i) => i !== index),
    );
  };

  const transportCount = formData.transportRequirements.length;
  const servicesError = fieldErrors?.includedServices?.[0];
  const transportError = fieldErrors?.transportRequirements?.[0];
  const inclusionsError = fieldErrors?.inclusions?.[0];
  const exclusionsError = fieldErrors?.exclusions?.[0];

  return (
    <div className="flex flex-col gap-5">
      {/* GROUP 1: service inclusion checklist */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Included services</CardTitle>
          <CardDescription>
            Pick every service this package promises.{" "}
            {formData.includedServices.length} selected.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div
            role="group"
            aria-label="Included services"
            className="flex flex-wrap gap-2"
          >
            {ALL_PRESET_SERVICES.map((srv) => {
              const isChecked = formData.includedServices.includes(srv);
              return (
                <Button
                  key={srv}
                  type="button"
                  size="sm"
                  className="min-h-0"
                  variant={isChecked ? "secondary" : "outline_without_border"}
                  aria-pressed={isChecked}
                  onClick={() => togglePresetService(srv)}
                >
                  {isChecked ? <Check /> : null}
                  {srv}
                </Button>
              );
            })}
          </div>
          {servicesError ? (
            <p className="text-xs text-destructive">{servicesError}</p>
          ) : null}
        </CardContent>
      </section>

      {/* GROUP 2: accommodation standards, one collapsible section per city */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Accommodation standards</CardTitle>
          <CardDescription>
            What each Departure Group must arrange in Makkah and Madinah.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion multiple defaultValue={["makkah"]}>
            {ACCOMMODATION_CITIES.map((city) => {
              const standard = formData[city.standardKey];
              const nights = formData[city.nightsKey];
              const cityError = fieldErrors?.[city.standardKey]?.[0];
              return (
                <AccordionItem key={city.id} value={city.id}>
                  <AccordionTrigger>
                    <span className="flex flex-col gap-0.5">
                      <span>{city.title}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {standard || "Rating not set"} · {nights} night
                        {nights === 1 ? "" : "s"}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="flex flex-col gap-4 px-1 pt-2 pb-4">
                    <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
                      <Field error={cityError}>
                        <SelectField
                          label="Standard Rating"
                          required
                          value={standard}
                          options={HOTEL_STANDARDS}
                          onSelect={(s) => updateField(city.standardKey, s)}
                          invalid={Boolean(cityError)}
                        />
                      </Field>

                      <TextField
                        label="Nights"
                        type="number"
                        min={0}
                        max={PACKAGE_LIMITS.maxDays}
                        value={nights}
                        onChange={(e) =>
                          updateField(
                            city.nightsKey,
                            parseCount(e.target.value, PACKAGE_LIMITS.maxDays) || 0,
                          )
                        }
                        className="text-xs"
                      />
                    </div>

                    <TextAreaField
                      label="Customer-facing Wording"
                      required
                      maxLength={PACKAGE_LIMITS.mediumText}
                      value={formData[city.wordingKey]}
                      onChange={(e) =>
                        updateField(city.wordingKey, e.target.value)
                      }
                      placeholder={city.wordingPlaceholder}
                      className="text-xs"
                    />

                    <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
                      <SelectField
                        label="Target Distance"
                        value={formData[city.distanceKey]}
                        options={HARAM_DISTANCES}
                        onSelect={(d) => updateField(city.distanceKey, d)}
                      />
                      <SelectField
                        label="Meal Plan"
                        value={formData[city.mealKey]}
                        options={MEAL_PLANS}
                        onSelect={(m) => updateField(city.mealKey, m)}
                      />
                    </div>

                    {/* Exact hotel guarantee toggle */}
                    <Card variant="md-shadow" className="gap-0! px-4 py-4">
                      <div className="flex items-center gap-0 justify-between">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            Exact Hotel Guarantee
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Promise a named hotel instead of &ldquo;or
                            similar&rdquo;.
                          </p>
                        </div>
                        <Switch
                          aria-label={`${city.title}: exact hotel guarantee`}
                          checked={formData[city.guaranteeKey]}
                          onCheckedChange={(chk) =>
                            updateField(city.guaranteeKey, chk)
                          }
                        />
                      </div>

                      {formData[city.guaranteeKey] && (
                        <div className="flex flex-col gap-3">
                          <TextField
                            label="Hotel Name"
                            maxLength={PACKAGE_LIMITS.shortText}
                            value={formData[city.hotelKey]}
                            onChange={(e) =>
                              updateField(city.hotelKey, e.target.value)
                            }
                            className="text-xs font-medium"
                          />
                          <TextField
                            label="Display Name"
                            maxLength={PACKAGE_LIMITS.shortText}
                            value={formData[city.displayKey]}
                            onChange={(e) =>
                              updateField(city.displayKey, e.target.value)
                            }
                            className="text-xs"
                          />
                        </div>
                      )}
                    </Card>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </CardContent>
      </section>

      {/* GROUP 3: transport requirements */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Default transport requirements</CardTitle>
          <CardDescription>
            Routes each Departure Group must cover.
          </CardDescription>
          <CardAction>
            <Button
              type="button"
              variant="outline_without_border"
              size="sm"
              onClick={addTransportReq}
              disabled={transportCount >= PACKAGE_LIMITS.transportRequirements}
            >
              <Plus /> Add Transport Route
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {formData.transportRequirements.map((tr, idx) => (
            <Card variant="md-shadow" key={tr.id} className="gap-4 p-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Bus className="size-3.5 text-muted-foreground" />
                  {tr.routeLabel || `Route ${idx + 1}`}
                </CardTitle>
                <CardDescription className="text-xs">
                  Route {idx + 1} of {transportCount}
                </CardDescription>
                <CardAction className="flex items-center gap-0.5">
                  <RowActions
                    noun="route"
                    number={idx + 1}
                    index={idx}
                    count={transportCount}
                    onMove={routes.move}
                    onRemove={routes.remove}
                    keepOne
                  />
                </CardAction>
              </CardHeader>

              <CardContent>
                <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @xl:grid-cols-4">
                  <TextField
                    label="Route Label"
                    required
                    maxLength={PACKAGE_LIMITS.title}
                    value={tr.routeLabel}
                    onChange={(e) =>
                      updateTransportReq(idx, { routeLabel: e.target.value })
                    }
                    className="text-xs font-medium"
                  />

                  <TextField
                    label="Start"
                    maxLength={PACKAGE_LIMITS.shortText}
                    value={tr.startLocation}
                    onChange={(e) =>
                      updateTransportReq(idx, { startLocation: e.target.value })
                    }
                    className="text-xs"
                  />

                  <TextField
                    label="Destination"
                    maxLength={PACKAGE_LIMITS.shortText}
                    value={tr.destination}
                    onChange={(e) =>
                      updateTransportReq(idx, { destination: e.target.value })
                    }
                    className="text-xs"
                  />

                  <SelectField
                    label="Transport"
                    value={tr.vehicleStandard}
                    options={VEHICLE_STANDARDS}
                    onSelect={(v) =>
                      updateTransportReq(idx, { vehicleStandard: v })
                    }
                  />
                </div>
              </CardContent>
            </Card>
          ))}
          {transportError ? (
            <p className="text-xs text-destructive">{transportError}</p>
          ) : null}
        </CardContent>
      </section>

      {/* GROUPS 4 and 5: customer-facing inclusions and exclusions */}
      <StringListSection
        title="Customer-facing inclusions"
        description="What customers are told is included in the price."
        noun="inclusion"
        placeholder="e.g Visa Processing, Meals, Entrance Fees etc."
        draft={formData.customInclusionInput}
        onDraftChange={(value) => updateField("customInclusionInput", value)}
        onAdd={() => addListItem("inclusions", "customInclusionInput")}
        items={formData.inclusions}
        onRemove={(index) => removeListItem("inclusions", index)}
        error={inclusionsError}
        Icon={CheckCircle2}
        iconClassName={TONE_TEXT.success}
      />
      <StringListSection
        title="Customer-facing exclusions"
        description="What customers are told is not included in the price."
        noun="exclusion"
        placeholder="e.g Excess Baggage Charges"
        draft={formData.customExclusionInput}
        onDraftChange={(value) => updateField("customExclusionInput", value)}
        onAdd={() => addListItem("exclusions", "customExclusionInput")}
        items={formData.exclusions}
        onRemove={(index) => removeListItem("exclusions", index)}
        error={exclusionsError}
        Icon={XCircle}
        iconClassName={TONE_TEXT.danger}
        textClassName="text-muted-foreground"
      />
    </div>
  );
};

export default StepServiceStandards;
