"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { PhoneInput } from "@/components/ui/phone-input";
import { DateTimePicker } from "@/components/shared/date-time-picker";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import {
  SheetAccordion,
  SheetAccordionSection,
} from "@/components/shared/sheet-accordion";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { UI_FEEDBACK, UI_ICON, UI_TEXT } from "@/design-tokens";
import { CURRENT_CURRENCY } from "@/lib/data/suppliers/suppliers-copy";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { colomboLocalDateTimeToIso } from "@/lib/date";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { transportSchema } from "@/lib/validations/departure-groups";
import { Link2Off, Loader2, TriangleAlert } from "lucide-react";
import React, { useEffect, useRef, useState, useTransition } from "react";

import {
  listActiveSuppliersAction,
  upsertGroupTransportAction,
  type ActiveSupplierOption,
} from "../../actions";
import type { DepartureGroupTransport, SupplierStatus } from "../../types";
import { SUPPLIER_STATUS_LABELS } from "../../utils";
import { SUPPLIER_TYPES_BY_CONTEXT } from "./supplier-picker-types";
import {
  autoRouteLabel,
  contactsSummary,
  costSummary,
  generateTransportReference,
  journeySummary,
  routeLabelOf,
  seatAllocation,
  supplierSummary,
  toCount,
  toFormValues,
  VEHICLE_LABELS,
  vehicleSummary,
  type TransportFormValues,
  type VehicleType,
} from "./transport-form";

const STATUSES = Object.keys(SUPPLIER_STATUS_LABELS) as SupplierStatus[];
const VEHICLE_TYPES = Object.keys(VEHICLE_LABELS) as VehicleType[];

type SectionId = "journey" | "vehicle" | "supplier" | "contacts" | "cost";

/** Which section holds each field, in the order the fields appear. */
const FIELD_SECTIONS = {
  origin: "journey",
  destination: "journey",
  routeLabel: "journey",
  pickupAt: "journey",
  pickupLocation: "journey",
  passengerCount: "vehicle",
  vehicleType: "vehicle",
  vehicleCapacity: "vehicle",
  supplierId: "supplier",
  supplierName: "supplier",
  status: "supplier",
  bookingReference: "supplier",
  driverName: "contacts",
  driverPhone: "contacts",
  coordinatorName: "contacts",
  coordinatorPhone: "contacts",
  internalCost: "cost",
  notes: "cost",
} satisfies Record<string, SectionId>;

type FieldName = keyof typeof FIELD_SECTIONS;
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_ORDER = Object.keys(FIELD_SECTIONS) as FieldName[];

const defaultSections = (isEdit: boolean): SectionId[] =>
  isEdit ? ["journey"] : ["journey", "vehicle"];

const PAIR = "grid gap-3 sm:grid-cols-2";

interface AddEditTransportSheetProps {
  /** Null to add a new transport route. */
  transport: DepartureGroupTransport | null;
  departureGroupId: string;
  role: StaffRole;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Creates or edits a transport route. One scrolling form in five sections that
 * open independently; a closed section says what it holds.
 */
const AddEditTransportSheet = ({
  transport,
  departureGroupId,
  role,
  open,
  onOpenChange,
}: AddEditTransportSheetProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const isEdit = transport !== null;

  const freshValues = () =>
    toFormValues(transport, generateTransportReference());
  const [initial, setInitial] = useState(freshValues);
  const [values, setValues] = useState(initial);
  const [openSections, setOpenSections] = useState(() =>
    defaultSections(isEdit),
  );
  const [editingLabel, setEditingLabel] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [supplierOptions, setSupplierOptions] = useState<
    ActiveSupplierOption[]
  >([]);
  const formRef = useRef<HTMLFormElement>(null);

  // Keyed on the route, not the object: a refresh of the group behind the sheet
  // must not throw away what has been typed.
  useResetOnOpen(open, transport?.id ?? "", () => {
    const next = freshValues();
    setInitial(next);
    setValues(next);
    setOpenSections(defaultSections(isEdit));
    setEditingLabel(false);
    setErrors({});
    setError(null);
  });

  useEffect(() => {
    if (!open) return;
    listActiveSuppliersAction([...SUPPLIER_TYPES_BY_CONTEXT.TRANSPORT]).then(
      (res) => {
        if (res.ok) setSupplierOptions(res.suppliers);
      },
    );
  }, [open]);

  const isDirty = JSON.stringify(values) !== JSON.stringify(initial);
  const { attempt, prompt } = useDiscardGuard({
    isDirty: open && isDirty,
    onDiscard: () => onOpenChange(false),
  });
  const dismiss = () => {
    if (!isPending) attempt();
  };

  const set = <K extends keyof TransportFormValues>(
    key: K,
    value: TransportFormValues[K],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    // Origin and destination also feed the generated route label.
    const fixed: string[] =
      key === "customLabel" || key === "origin" || key === "destination"
        ? [key, "routeLabel"]
        : [key];
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([name]) => !fixed.includes(name)),
      ),
    );
  };

  const autoLabel = autoRouteLabel(values.origin, values.destination);
  const routeLabel = routeLabelOf(values);
  const showLabelInput =
    editingLabel || (values.customLabel !== null && !routeLabel);
  const seats = seatAllocation(values);
  // A route copied from the template may have no time yet, and must stay editable.
  const pickupRequired = !isEdit || initial.pickupAt !== "";

  /** Opens every section with an error and puts the cursor in the first one. */
  const showErrors = (found: FieldErrors) => {
    setErrors(found);
    const invalid = FIELD_ORDER.filter((name) => found[name]);
    if (invalid.length === 0) return;
    setOpenSections((current) => [
      ...new Set([...current, ...invalid.map((name) => FIELD_SECTIONS[name])]),
    ]);
    if (invalid.includes("routeLabel") && values.customLabel !== null) {
      setEditingLabel(true);
    }
    // Two frames: the section has to be open before its field can take focus.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const field = formRef.current?.querySelector(
          `[data-field="${invalid[0]}"]`,
        );
        const control =
          field?.querySelector<HTMLElement>("button") ??
          field?.querySelector<HTMLElement>("input:not([readonly]), textarea");
        control?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: "center" });
      }),
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    setError(null);

    const text = (value: string) => value.trim() || undefined;
    const check = transportSchema.safeParse({
      id: transport?.id,
      departureGroupId,
      templateTransportRequirementId:
        transport?.templateTransportRequirementId ?? undefined,
      routeLabel,
      origin: values.origin.trim(),
      destination: values.destination.trim(),
      status: values.status,
      supplierName: text(values.supplierName),
      supplierId: values.supplierId,
      bookingReference: text(values.bookingReference),
      vehicleType: values.vehicleType,
      vehicleCapacity: toCount(values.vehicleCapacity),
      passengerCount: toCount(values.passengerCount),
      pickupAt: colomboLocalDateTimeToIso(values.pickupAt),
      pickupLocation: text(values.pickupLocation),
      driverName: text(values.driverName),
      driverPhone: text(values.driverPhone),
      coordinatorName: text(values.coordinatorName),
      coordinatorPhone: text(values.coordinatorPhone),
      internalCost: values.internalCost.trim()
        ? Number(values.internalCost)
        : undefined,
      notes: text(values.notes),
    });

    const found: FieldErrors = {};
    for (const issue of check.error?.issues ?? []) {
      const name = issue.path[0] as FieldName;
      found[name] ??= issue.message;
    }
    // An empty generated label is already explained by origin or destination.
    if (values.customLabel === null && !autoLabel) delete found.routeLabel;
    if (pickupRequired && !values.pickupAt) {
      found.pickupAt = "Pickup date and time is required.";
    }

    if (!check.success || Object.keys(found).length > 0) {
      showErrors(found);
      if (!FIELD_ORDER.some((name) => found[name])) {
        setError(say("That transport route is not valid."));
      }
      return;
    }

    startTransition(async () => {
      try {
        const result = await upsertGroupTransportAction(check.data);
        if (!result.ok) {
          setError(result.error);
          showErrors(
            Object.fromEntries(
              Object.entries(
                ("fieldErrors" in result && result.fieldErrors) || {},
              ).map(([name, messages]) => [name, (messages as string[])[0]]),
            ),
          );
          return;
        }
        toast.add({
          title: say("Transport route saved"),
          description: routeLabel,
        });
        onOpenChange(false);
      } catch {
        setError(say("The route did not reach the server. Try again."));
      }
    });
  };

  const textField = (
    name: Exclude<FieldName, "vehicleType" | "status" | "supplierId">,
    label: string,
    props: React.ComponentProps<"input"> = {},
    required = false,
  ) => {
    const Control = props.type === "tel" ? PhoneInput : InputGroupInput;
    return (
      <Field name={name} error={errors[name]}>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>
              {label}
              {required && <span className="text-destructive">*</span>}
            </InputGroupText>
          </InputGroupAddon>
          <Control
            aria-label={label}
            aria-required={required || undefined}
            aria-invalid={errors[name] ? true : undefined}
            value={values[name as keyof TransportFormValues] as string}
            onChange={(e) =>
              set(name as keyof TransportFormValues, e.target.value)
            }
            {...props}
          />
        </InputGroup>
      </Field>
    );
  };

  const pickupPlaceholder = /airport/i.test(values.origin)
    ? "Arrivals hall, Terminal 1"
    : /station/i.test(values.origin)
      ? "Station main entrance"
      : "Hotel lobby";

  return (
    <Sheet
      open={open}
      busy={isPending}
      guardTyping={false}
      onOpenChange={(next) => (next ? onOpenChange(true) : dismiss())}
    >
      <SheetContent className="gap-0 sm:max-w-xl!">
        <SheetHeader className="px-5 pr-12">
          <SheetTitle>
            {isEdit ? say("Edit Transport Route") : say("Add Transport Route")}
          </SheetTitle>
          <SheetDescription>
            {isEdit
              ? say("Update transport arrangements for this group.")
              : say("Arrange transport for this group.")}
          </SheetDescription>
        </SheetHeader>

        <form
          ref={formRef}
          onSubmit={submit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto custom-scroll">
            <SheetAccordion
              value={openSections}
              onValueChange={setOpenSections}
            >
              <SheetAccordionSection
                value="journey"
                title={say("Journey & Schedule")}
                summary={journeySummary(values)}
              >
                <div className={PAIR}>
                  {textField(
                    "origin",
                    "Origin",
                    { placeholder: "Jeddah Airport", autoFocus: !isEdit },
                    true,
                  )}
                  {textField(
                    "destination",
                    "Destination",
                    { placeholder: "Makkah" },
                    true,
                  )}
                </div>

                <Field name="routeLabel" error={errors.routeLabel}>
                  {showLabelInput && (
                    <InputGroup>
                      <InputGroupAddon align="block-start">
                        <InputGroupText>
                          {say("Route label")}
                          <span className="text-destructive">*</span>
                        </InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={say("Route label")}
                        aria-invalid={errors.routeLabel ? true : undefined}
                        value={values.customLabel ?? autoLabel}
                        onChange={(e) => set("customLabel", e.target.value)}
                        placeholder="Jeddah Airport → Makkah"
                        autoFocus={editingLabel}
                      />
                    </InputGroup>
                  )}
                  <div className="flex w-full flex-wrap items-center gap-x-3">
                    {!showLabelInput && (
                      <>
                        <span className="min-w-0 text-sm break-words">
                          <span className="text-muted-foreground">
                            {say("Route label:")}{" "}
                          </span>
                          {routeLabel || (
                            <span className="text-muted-foreground">
                              {say("filled in from origin and destination")}
                            </span>
                          )}
                        </span>
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          className="px-0"
                          onClick={() => setEditingLabel(true)}
                        >
                          {say("Customise")}
                        </Button>
                      </>
                    )}
                    {values.customLabel !== null && (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        className="px-0"
                        onClick={() => {
                          set("customLabel", null);
                          setEditingLabel(false);
                        }}
                      >
                        {say("Use automatic label")}
                      </Button>
                    )}
                  </div>
                </Field>

                <Field name="pickupAt" error={errors.pickupAt}>
                  <DateTimePicker
                    label={say("Pickup date and time")}
                    required={pickupRequired}
                    invalid={Boolean(errors.pickupAt)}
                    value={values.pickupAt}
                    onChange={(next) => set("pickupAt", next)}
                  />
                </Field>
                {textField("pickupLocation", "Pickup location", {
                  placeholder: pickupPlaceholder,
                })}
              </SheetAccordionSection>

              <SheetAccordionSection
                value="vehicle"
                title={say("Vehicle & Passengers")}
                summary={vehicleSummary(values)}
                warning={seats !== null && seats.remaining < 0}
              >
                {textField("passengerCount", "Passengers assigned", {
                  type: "number",
                  inputMode: "numeric",
                  min: 0,
                  placeholder: "45",
                })}
                <div className={PAIR}>
                  <Field name="vehicleType" error={errors.vehicleType}>
                    <SelectMenu
                      label={say("Vehicle type")}
                      display={say(VEHICLE_LABELS[values.vehicleType])}
                    >
                      {VEHICLE_TYPES.map((option) => (
                        <DropdownMenuItem
                          key={option}
                          selected={values.vehicleType === option}
                          onClick={() => set("vehicleType", option)}
                        >
                          {say(VEHICLE_LABELS[option])}
                        </DropdownMenuItem>
                      ))}
                    </SelectMenu>
                  </Field>
                  {textField("vehicleCapacity", "Vehicle capacity", {
                    type: "number",
                    inputMode: "numeric",
                    min: 0,
                    placeholder: "49",
                  })}
                </div>

                {seats && (
                  <div role="status" className="flex flex-col gap-1.5">
                    <div
                      aria-hidden
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full",
                          seats.remaining < 0
                            ? "bg-destructive"
                            : "bg-primary",
                        )}
                        style={{
                          width: `${Math.min(100, (seats.passengers / seats.capacity) * 100)}%`,
                        }}
                      />
                    </div>
                    <span
                      className={cn(
                        "flex items-center gap-1.5 text-xs tabular-nums",
                        seats.remaining < 0
                          ? TONE_TEXT.warning
                          : "text-muted-foreground",
                      )}
                    >
                      {seats.remaining < 0 && (
                        <TriangleAlert className="size-3.5 shrink-0" />
                      )}
                      {seats.passengers}{" "}{say("of")}{" "}{seats.capacity}{" "}{say("seats allocated ·")}{" "}
                      {seats.remaining < 0
                        ? td("overCapacity", { count: -seats.remaining })
                        : `${seats.remaining} remaining`}
                    </span>
                  </div>
                )}
              </SheetAccordionSection>

              <SheetAccordionSection
                value="supplier"
                title={say("Supplier & Booking")}
                summary={supplierSummary(values)}
              >
                <Field name="supplierId" error={errors.supplierId}>
                  <SelectMenu
                    label={say("Supplier")}
                    display={values.supplierName || "No supplier assigned"}
                    muted={!values.supplierName}
                  >
                    {values.supplierId && (
                      <DropdownMenuItem
                        onClick={() => {
                          set("supplierId", null);
                          set("supplierName", "");
                        }}
                        className="text-muted-foreground"
                      >
                        <Link2Off className={UI_ICON.sm} />{" "}{say("Clear supplier")}
                      </DropdownMenuItem>
                    )}
                    {supplierOptions.length === 0 ? (
                      <div className={`${UI_TEXT.meta} max-w-56 px-2 py-1.5`}>
                        {say("No transport companies or brokers in your Supplier Directory yet.")}
                      </div>
                    ) : (
                      supplierOptions.map((supplier) => (
                        <DropdownMenuItem
                          key={supplier.id}
                          selected={values.supplierId === supplier.id}
                          onClick={() => {
                            set("supplierId", supplier.id);
                            set("supplierName", supplier.name);
                          }}
                        >
                          {supplier.name}
                        </DropdownMenuItem>
                      ))
                    )}
                  </SelectMenu>
                  {supplierOptions.length === 0 && (
                    <a
                      href="/suppliers"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline"
                    >
                      {say("Add a transport company to your Supplier Directory →")}
                    </a>
                  )}
                </Field>
                <div className={PAIR}>
                  <Field name="status" error={errors.status}>
                    <SelectMenu
                      label={say("Booking status")}
                      display={say(SUPPLIER_STATUS_LABELS[values.status])}
                    >
                      {STATUSES.map((option) => (
                        <DropdownMenuItem
                          key={option}
                          selected={values.status === option}
                          onClick={() => set("status", option)}
                        >
                          {say(SUPPLIER_STATUS_LABELS[option])}
                        </DropdownMenuItem>
                      ))}
                    </SelectMenu>
                  </Field>
                  {textField("bookingReference", "Booking reference", {
                    placeholder: "TRN-REF-0042",
                  })}
                </div>
              </SheetAccordionSection>

              <SheetAccordionSection
                value="contacts"
                title={say("Driver & Coordinator")}
                summary={contactsSummary(values)}
              >
                <div className={PAIR}>
                  {textField("driverName", "Driver name", {
                    placeholder: "Ahmed Saleem",
                  })}
                  {textField("driverPhone", "Driver phone", {
                    type: "tel",
                    className: "tabular-nums",
                    placeholder: "+966 50 123 4567",
                  })}
                </div>
                <div className={PAIR}>
                  {textField("coordinatorName", "Coordinator name", {
                    placeholder: "Fathima Rizwan",
                  })}
                  {textField("coordinatorPhone", "Coordinator phone", {
                    type: "tel",
                    className: "tabular-nums",
                    placeholder: "+94 77 123 4567",
                  })}
                </div>
              </SheetAccordionSection>

              <SheetAccordionSection
                value="cost"
                title={can.viewSupplierCosts ? say("Cost & Notes") : say("Notes")}
                summary={costSummary(values, can.viewSupplierCosts)}
              >
                {can.viewSupplierCosts && (
                  <Field name="internalCost" error={errors.internalCost}>
                    <InputGroup>
                      <InputGroupAddon align="block-start">
                        <InputGroupText>{say("Internal cost")}</InputGroupText>
                      </InputGroupAddon>
                      <ButtonGroup className="w-full items-center">
                        <InputGroupInput
                          aria-label={say("Currency")}
                          value={CURRENT_CURRENCY}
                          readOnly
                          tabIndex={-1}
                          className="flex-1"
                        />
                        <CurrencyInput
                          aria-label={say("Internal cost")}
                          aria-invalid={errors.internalCost ? true : undefined}
                          value={
                            values.internalCost === ""
                              ? ""
                              : Number(values.internalCost)
                          }
                          onValueChange={(next) =>
                            set("internalCost", String(next))
                          }
                          placeholder="150,000"
                          className="flex-6"
                        />
                      </ButtonGroup>
                    </InputGroup>
                  </Field>
                )}
                <Field name="notes" error={errors.notes}>
                  <InputGroup className="min-h-fit">
                    <InputGroupAddon align="block-start">
                      <InputGroupText>{say("Notes")}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupTextarea
                      aria-label={say("Notes")}
                      aria-invalid={errors.notes ? true : undefined}
                      value={values.notes}
                      onChange={(e) => set("notes", e.target.value)}
                      rows={3}
                      placeholder={say("Meeting point, luggage, special requests")}
                      className="max-h-40 overflow-y-auto"
                    />
                  </InputGroup>
                </Field>
              </SheetAccordionSection>
            </SheetAccordion>
          </div>

          {error && (
            <div
              role="alert"
              className={cn(UI_FEEDBACK.errorBanner, "mx-5 mb-3")}
            >
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}

          <SheetFooter className="px-5">
            <Button type="button" variant="ghost" onClick={dismiss}>
              {say("Cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" />}
              {isEdit ? say("Save Changes") : say("Add Transport Route")}
            </Button>
          </SheetFooter>
        </form>
        {prompt}
      </SheetContent>
    </Sheet>
  );
};

/** A field with its error underneath, and a hook for focusing it. */
function Field({
  name,
  error,
  children,
}: {
  name: FieldName;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-field={name} className="flex min-w-0 flex-col items-start gap-1">
      {children}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}

/** A choose-one field: the value in an input, the choices in a menu. */
function SelectMenu({
  label,
  display,
  muted = false,
  children,
}: {
  label: string;
  display: string;
  muted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="w-full" aria-label={`${label}: ${display}`}>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>{label}</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            readOnly
            tabIndex={-1}
            value={display}
            className={cn("cursor-pointer", muted && "text-muted-foreground")}
          />
        </InputGroup>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-64 min-w-56 overflow-y-auto"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default AddEditTransportSheet;
