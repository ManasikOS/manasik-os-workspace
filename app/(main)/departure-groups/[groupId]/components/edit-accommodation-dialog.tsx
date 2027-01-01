"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import {
  SheetAccordion,
  SheetAccordionSection,
} from "@/components/shared/sheet-accordion";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import {
  createAccommodationSchema,
  updateAccommodationSchema,
} from "@/lib/validations/departure-groups";
import { CURRENT_CURRENCY } from "@/lib/data/suppliers/suppliers-copy";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import {
  ChevronDownIcon,
  Loader2,
  TriangleAlert,
  Link2Off,
} from "lucide-react";

import {
  createAccommodationAction,
  listActiveSuppliersAction,
  updateAccommodationAction,
  type ActiveSupplierOption,
} from "../../actions";
import type {
  AccommodationCity,
  DepartureGroupAccommodation,
} from "../../types";
import { formatLedgerAmount, SUPPLIER_STATUS_LABELS } from "../../utils";
import { SUPPLIER_TYPES_BY_CONTEXT } from "./supplier-picker-types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ButtonGroup } from "@/components/ui/button-group";
import { format, parseISO } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { DatePicker, toLocalInputValue } from "@/components/shared/date-time-picker";
import { CurrencyInput } from "@/components/ui/currency-input";
import { useEffect, useState, useTransition } from "react";
import { UI_FEEDBACK, UI_GRID, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

type SupplierStatus = keyof typeof SUPPLIER_STATUS_LABELS;

const STATUSES = Object.keys(SUPPLIER_STATUS_LABELS) as SupplierStatus[];

const CITY_LABELS: Record<string, string> = {
  MAKKAH: "Makkah",
  MADINAH: "Madinah",
  MINA: "Mina",
  ARAFAT: "Arafat",
  OTHER: "Other",
};

type SectionId = "stay" | "rooms" | "supplier" | "cost";

/** Which section holds each field a save can be refused for. */
const FIELD_SECTIONS: Partial<Record<string, SectionId>> = {
  hotelName: "stay",
  city: "stay",
  checkInDate: "stay",
  checkOutDate: "stay",
  roomCapacity: "rooms",
  roomsReserved: "rooms",
  mealPlan: "rooms",
  distanceDescription: "rooms",
  supplierId: "supplier",
  supplierName: "supplier",
  status: "supplier",
  bookingReference: "supplier",
  internalCost: "cost",
  notes: "cost",
};

const defaultSections = (isEdit: boolean): SectionId[] =>
  isEdit ? ["stay"] : ["stay", "rooms"];

const shortDate = (date: string) =>
  date ? format(parseISO(date), "d MMM yyyy") : "not set";

interface EditAccommodationSheetProps {
  /** Null to add a new accommodation block. */
  accommodation: DepartureGroupAccommodation | null;
  departureGroupId: string;
  role: StaffRole;
  open: boolean;
  setOpen: (value: boolean) => void;
}

const CITY_OPTIONS = Object.keys(CITY_LABELS) as AccommodationCity[];

/**
 * Adds or edits an accommodation block (not rooms — those are assigned
 * separately). `accommodation === null` means "add a new block" — the copy
 * checklist at group creation only decides what gets copied in up front, so
 * this is the only way to add a hotel to a group that skipped (or has run
 * out of) copied blocks.
 */
const EditAccommodationSheet = ({
  accommodation,
  departureGroupId,
  role,
  open,
  setOpen,
}: EditAccommodationSheetProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const isEdit = accommodation !== null;

  const [city, setCity] = useState<AccommodationCity>(
    accommodation?.city ?? "MAKKAH",
  );
  const [hotelName, setHotelName] = useState(accommodation?.hotelName ?? "");
  const [supplierName, setSupplierName] = useState(
    accommodation?.supplierName ?? "",
  );
  const [supplierId, setSupplierId] = useState<string | null>(
    accommodation?.supplierId ?? null,
  );
  const [supplierOptions, setSupplierOptions] = useState<
    ActiveSupplierOption[]
  >([]);
  const [bookingReference, setBookingReference] = useState(
    accommodation?.bookingReference ??
      `REF-HOTEL-${departureGroupId.slice(0, 4)}`,
  );
  const [status, setStatus] = useState<SupplierStatus>(
    (accommodation?.status as SupplierStatus) ?? "NOT_REQUESTED",
  );
  const [checkInDate, setCheckInDate] = useState(
    accommodation?.checkInDate ?? "",
  );
  const [checkOutDate, setCheckOutDate] = useState(
    accommodation?.checkOutDate ?? "",
  );
  const [roomCapacity, setRoomCapacity] = useState(
    String(accommodation?.roomCapacity ?? 0),
  );
  const [roomsReserved, setRoomsReserved] = useState(
    String(accommodation?.roomsReserved ?? 0),
  );
  const [mealPlan, setMealPlan] = useState(accommodation?.mealPlan ?? "");
  const [distanceDescription, setDistanceDescription] = useState(
    accommodation?.distanceDescription ?? "",
  );
  const [internalCost, setInternalCost] = useState(
    accommodation?.internalCost != null
      ? String(accommodation.internalCost)
      : "",
  );
  const [notes, setNotes] = useState(accommodation?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState(() =>
    defaultSections(isEdit),
  );

  // The sheet stays mounted between opens (so it can animate), so the form
  // has to re-sync from `accommodation` each time it opens rather than only
  // on first mount.
  useResetOnOpen(open, accommodation?.id ?? "", () => {
    setCity(accommodation?.city ?? "MAKKAH");
    setHotelName(accommodation?.hotelName ?? "");
    setSupplierName(accommodation?.supplierName ?? "");
    setSupplierId(accommodation?.supplierId ?? null);
    setBookingReference(
      accommodation?.bookingReference ??
        `REF-HOTEL-${departureGroupId.slice(0, 4)}`,
    );
    setStatus((accommodation?.status as SupplierStatus) ?? "NOT_REQUESTED");
    setCheckInDate(accommodation?.checkInDate ?? "");
    setCheckOutDate(accommodation?.checkOutDate ?? "");
    setRoomCapacity(String(accommodation?.roomCapacity ?? 0));
    setRoomsReserved(String(accommodation?.roomsReserved ?? 0));
    setMealPlan(accommodation?.mealPlan ?? "");
    setDistanceDescription(accommodation?.distanceDescription ?? "");
    setInternalCost(
      accommodation?.internalCost != null
        ? String(accommodation.internalCost)
        : "",
    );
    setNotes(accommodation?.notes ?? "");
    setError(null);
    setOpenSections(defaultSections(isEdit));
  });

  /** Shows the message and opens the sections holding the refused fields. */
  const refuse = (message: string, fields: PropertyKey[]) => {
    setError(message);
    const sections = fields.flatMap(
      (field) => FIELD_SECTIONS[String(field)] ?? [],
    );
    setOpenSections((current) => [...new Set([...current, ...sections])]);
  };

  useEffect(() => {
    if (!open) return;
    listActiveSuppliersAction([
      ...SUPPLIER_TYPES_BY_CONTEXT.ACCOMMODATION,
    ]).then((res) => {
      if (res.ok) setSupplierOptions(res.suppliers);
    });
  }, [open]);

  const submit = () => {
    setError(null);

    const basePayload = {
      departureGroupId,
      hotelName: hotelName.trim(),
      supplierName: supplierName.trim() || undefined,
      supplierId,
      bookingReference: bookingReference.trim() || undefined,
      status,
      checkInDate: checkInDate.trim(),
      checkOutDate: checkOutDate.trim(),
      roomCapacity: Math.max(0, Math.round(Number(roomCapacity) || 0)),
      roomsReserved: Math.max(0, Math.round(Number(roomsReserved) || 0)),
      mealPlan: mealPlan.trim() || undefined,
      distanceDescription: distanceDescription.trim() || undefined,
      internalCost: internalCost.trim() ? Number(internalCost) : undefined,
      notes: notes.trim() || undefined,
    };

    if (isEdit) {
      const check = updateAccommodationSchema.safeParse({
        ...basePayload,
        id: accommodation.id,
      });
      if (!check.success) {
        refuse(
          check.error.issues[0]?.message ?? "That accommodation is not valid.",
          check.error.issues.map((issue) => issue.path[0]),
        );
        return;
      }

      startTransition(async () => {
        const result = await updateAccommodationAction(check.data);
        if (!result.ok) {
          refuse(
            result.error,
            Object.keys(("fieldErrors" in result && result.fieldErrors) || {}),
          );
          return;
        }

        toast.add({
          title: say("Accommodation updated"),
          description: result.hotelName,
        });
        setOpen(false);
      });
      return;
    }

    const check = createAccommodationSchema.safeParse({ ...basePayload, city });
    if (!check.success) {
      refuse(
        check.error.issues[0]?.message ?? "That accommodation is not valid.",
        check.error.issues.map((issue) => issue.path[0]),
      );
      return;
    }

    startTransition(async () => {
      const result = await createAccommodationAction(check.data);
      if (!result.ok) {
        refuse(
          result.error,
          Object.keys(("fieldErrors" in result && result.fieldErrors) || {}),
        );
        return;
      }

      toast.add({
        title: say("Accommodation added"),
        description: result.hotelName,
      });
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="max-w-xl! overflow-y-hidden custom-scroll gap-0">
        <SheetHeader className="px-5 pr-12">
          <SheetTitle>{isEdit ? say("Edit Accommodation") : say("Add Hotel")}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? (CITY_LABELS[accommodation.city] ?? accommodation.city)
              : say("Add an accommodation block for this group.")}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto custom-scroll">
          <SheetAccordion value={openSections} onValueChange={setOpenSections}>
            <SheetAccordionSection
              value="stay"
              title={say("Hotel & Stay")}
              summary={[
                td("hotelCity", { hotel: hotelName.trim() || say("Hotel not named"), city: say(CITY_LABELS[city]) }),
                checkInDate || checkOutDate
                  ? td("checkInOut", { from: shortDate(checkInDate), to: shortDate(checkOutDate) })
                  : "No dates",
              ]}
            >
              <InputGroup>
                <InputGroupAddon align="block-start">
                  <InputGroupText>
                    {say("Hotel name")}{" "}<span className="text-destructive">*</span>
                  </InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value)}
                  placeholder="Pullman Zamzam Makkah"
                  autoFocus
                />
              </InputGroup>
              {!isEdit && (
                <DropdownMenu>
                  <DropdownMenuTrigger className="w-full">
                    <InputGroup>
                      <InputGroupAddon align={"block-start"}>
                        <InputGroupText>
                          {say("City")}{" "}<span className="text-destructive">*</span>
                        </InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput readOnly value={say(CITY_LABELS[city])} />
                    </InputGroup>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-40">
                    {CITY_OPTIONS.map((option) => (
                      <DropdownMenuItem selected={city === option}
                        key={option}
                        onClick={() => setCity(option)}
                      >
                        {say(CITY_LABELS[option])}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <div className={UI_GRID.form}>
                <DatePicker
                  label={"Check-in"}
                  required
                  value={checkInDate}
                  onChange={(date) => {
                    setCheckInDate(date);
                  }}
                />
                <DatePicker
                  label={"Check-out"}
                  required
                  value={checkOutDate}
                  onChange={(date) => {
                    setCheckOutDate(date);
                  }}
                />
              </div>
            </SheetAccordionSection>

            <SheetAccordionSection
              value="rooms"
              title={say("Rooms & Meals")}
              summary={[
                td("reservedCapacity", { reserved: Number(roomsReserved) || 0, capacity: Number(roomCapacity) || 0 }),
                mealPlan.trim(),
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <div className={UI_GRID.form}>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Room capacity")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    type="number"
                    inputMode="numeric"
                    min={0}
                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                    value={roomCapacity}
                    onChange={(e) => setRoomCapacity(e.target.value)}
                    className="tabular-nums"
                  />
                </InputGroup>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Rooms reserved")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    type="number"
                    inputMode="numeric"
                    min={0}
                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                    value={roomsReserved}
                    onChange={(e) => setRoomsReserved(e.target.value)}
                    className="tabular-nums"
                  />
                </InputGroup>
              </div>

              <div className={UI_GRID.form}>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Meal plan")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={mealPlan}
                    onChange={(e) => setMealPlan(e.target.value)}
                    placeholder={say("Half board")}
                  />
                </InputGroup>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Distance")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={distanceDescription}
                    onChange={(e) => setDistanceDescription(e.target.value)}
                    placeholder={say("100m from Masjid al-Haram")}
                  />
                </InputGroup>
              </div>
            </SheetAccordionSection>

            <SheetAccordionSection
              value="supplier"
              title={say("Supplier & Booking")}
              summary={[
                supplierName || "No supplier assigned",
                SUPPLIER_STATUS_LABELS[status],
              ].join(" · ")}
            >
              <div className={UI_STACK.field}>
                <DropdownMenu>
                  <DropdownMenuTrigger className="w-full">
                    <InputGroup>
                      <InputGroupAddon align="block-start">
                        <InputGroupText>{say("Supplier")}</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        readOnly
                        value={supplierName || "No supplier assigned"}
                        className={
                          supplierName ? undefined : "text-muted-foreground"
                        }
                      />
                    </InputGroup>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="min-w-56 max-h-64 overflow-y-auto"
                  >
                    {supplierId && (
                      <DropdownMenuItem
                        onClick={() => {
                          setSupplierId(null);
                          setSupplierName("");
                        }}
                        className="text-muted-foreground"
                      >
                        <Link2Off className={UI_ICON.sm} />{" "}{say("Clear supplier")}
                      </DropdownMenuItem>
                    )}
                    {supplierOptions.length === 0 ? (
                      <div className={`${UI_TEXT.meta} px-2 py-1.5 max-w-56`}>
                        {say("No hotels or brokers in your Supplier Directory yet.")}
                      </div>
                    ) : (
                      supplierOptions.map((s) => (
                        <DropdownMenuItem selected={supplierId === s.id}
                          key={s.id}
                          onClick={() => {
                            setSupplierName(s.name);
                            setSupplierId(s.id);
                          }}
                        >
                          {s.name}
                        </DropdownMenuItem>
                      ))
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                {supplierOptions.length === 0 && (
                  <a
                    href="/suppliers"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    {say("Add a hotel to your Supplier Directory →")}
                  </a>
                )}
              </div>
              <div className={UI_GRID.form}>
                <DropdownMenu>
                  <DropdownMenuTrigger className="w-full">
                    <InputGroup>
                      <InputGroupAddon align={"block-start"}>
                        <InputGroupText>{say("Status")}</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        readOnly
                        value={say(SUPPLIER_STATUS_LABELS[status])}
                      />
                    </InputGroup>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-40">
                    {STATUSES.map((option) => (
                      <DropdownMenuItem
                        key={option}
                        onClick={() => setStatus(option)}
                      >
                        {say(SUPPLIER_STATUS_LABELS[option])}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Booking reference")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={bookingReference}
                    readOnly
                    disabled
                    title={say("Use the Reference button to change this.")}
                  />
                </InputGroup>
              </div>
            </SheetAccordionSection>

            <SheetAccordionSection
              value="cost"
              title={can.viewSupplierCosts ? say("Cost & Notes") : say("Notes")}
              summary={
                [
                  can.viewSupplierCosts && Number(internalCost) > 0
                    ? formatLedgerAmount(Number(internalCost))
                    : "",
                  notes.trim() ? "Notes added" : "",
                ]
                  .filter(Boolean)
                  .join(" · ") ||
                (can.viewSupplierCosts
                  ? "No cost or notes added"
                  : "No notes added")
              }
            >
              {can.viewSupplierCosts && (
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
                      value={internalCost === "" ? "" : Number(internalCost)}
                      onValueChange={(next) => setInternalCost(String(next))}
                      placeholder="150,000"
                      className="flex-6"
                    />
                  </ButtonGroup>
                </InputGroup>
              )}

              <InputGroup className="overflow-hidden min-h-fit">
                <InputGroupAddon align="block-start">
                  <InputGroupText>{say("Notes (optional)")}</InputGroupText>
                </InputGroupAddon>
                <InputGroupTextarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="max-h-24 overflow-y-auto"
                />
              </InputGroup>
            </SheetAccordionSection>
          </SheetAccordion>
        </div>

        {error && (
          <div role="alert" className={`${UI_FEEDBACK.errorBanner} mx-5 mb-3`}>
            <TriangleAlert className={UI_ICON.lead} />
            <span>{error}</span>
          </div>
        )}

        <SheetFooter className="px-5">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {say("Cancel")}
          </Button>
          <Button disabled={isPending} onClick={submit}>
            {isPending && <Loader2 className="animate-spin" />}
            {isEdit ? say("Save Changes") : say("Add Hotel")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default EditAccommodationSheet;
