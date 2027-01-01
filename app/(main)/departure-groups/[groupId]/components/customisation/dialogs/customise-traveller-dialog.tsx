"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { cn } from "@/lib/utils";
import { useMemo, useRef, useState } from "react";
import type { StaffRole } from "@/lib/access/departure-groups-access";

import type {
  DepartureGroupAccommodation,
  DepartureGroupBooking,
  DepartureGroupFlight,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  DepartureGroupPricing,
  DepartureGroupTransport,
  DeviationType,
  ServiceAddon,
} from "../../../../types";
import {
  DEVIATION_BY_TYPE,
  DEVIATION_FAMILY_META,
  type DeviationFamily,
  entriesForFamily,
} from "../deviation-registry";
import AddChargeDialog from "../../add-charge-dialog";
import ChangeRoomPreferenceDialog, {
  type RoomChangeDraft,
} from "../../change-room-preference-dialog";
import AssistanceDialog from "./assistance-dialog";
import CabinUpgradeDialog from "./cabin-upgrade-dialog";
import DocumentRequirementDialog from "./document-requirement-dialog";
import ExtendedStayDialog from "./extended-stay-dialog";
import ExtraNightsDialog from "./extra-nights-dialog";
import HotelUpgradeDialog from "./hotel-upgrade-dialog";
import ItineraryAdditionDialog from "./itinerary-addition-dialog";
import ItineraryOptOutDialog from "./itinerary-opt-out-dialog";
import LandOnlyDialog from "./land-only-dialog";
import MealPlanDialog from "./meal-plan-dialog";
import OtherDeviationDialog from "./other-deviation-dialog";
import OwnFlightDialog from "./own-flight-dialog";
import PickupPointDialog from "./pickup-point-dialog";
import PrivateTransferDialog from "./private-transfer-dialog";
import RoommateRequestDialog from "./roommate-request-dialog";
import SeatPreferenceDialog from "./seat-preference-dialog";
import ServiceAddonDialog from "./service-addon-dialog";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { ImpactContext } from "./impact-rail";
import { useDiscardGuard } from "@/components/shared/discard-guard";

type CustomiseTab = DeviationType | "ROOM_PREFERENCE" | "ADD_CHARGE";

interface TabEntry {
  key: CustomiseTab;
  label: string;
}

const FAMILY_ORDER: DeviationFamily[] = [
  "accommodation",
  "flight",
  "itinerary",
  "other",
];

function tabsForFamily(family: DeviationFamily): TabEntry[] {
  const deviationTabs: TabEntry[] = entriesForFamily(family).map((e) => ({
    key: e.type,
    label: e.label,
  }));

  if (family === "accommodation") {
    deviationTabs.push({ key: "ROOM_PREFERENCE", label: "Room preference" });
  }
  if (family === "other") {
    deviationTabs.push({ key: "ADD_CHARGE", label: "Add charge" });
  }

  return deviationTabs;
}

interface CustomiseTravellerDialogProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  open: boolean;
  onClose: () => void;
  flights: DepartureGroupFlight[];
  accommodations: DepartureGroupAccommodation[];
  transports: DepartureGroupTransport[];
  itinerary: DepartureGroupPackageSnapshot["itinerary"];
  groupTravellers: { id: string; name: string }[];
  addons: ServiceAddon[];
  bookings: DepartureGroupBooking[];
  manifest: DepartureGroupManifestRow[];
  pricing: DepartureGroupPricing;
  role: StaffRole;
  /** Opens on Room preference with this selection already made. */
  roomDraft?: RoomChangeDraft;
  onRoomSaved?: (bookingId: string, message: string) => void;
}

const CustomiseTravellerDialog = ({
  row,
  departureGroupId,
  open,
  onClose,
  flights,
  accommodations,
  transports,
  itinerary,
  groupTravellers,
  addons,
  bookings,
  manifest,
  pricing,
  role,
  roomDraft,
  onRoomSaved,
}: CustomiseTravellerDialogProps) => {
  const say = useDataLabel();
  const saving = useRef(false);
  const [activeFamily, setActiveFamily] = useState<DeviationFamily>(
    FAMILY_ORDER[0],
  );
  const [selectedTab, setSelectedTab] = useState<CustomiseTab | null>(
    () => tabsForFamily(FAMILY_ORDER[0])[0]?.key ?? null,
  );

  // Reset to the first family/tab whenever the dialog opens for a traveller.
  // Adjusting during render (rather than in an effect) avoids the extra
  // committed frame that would flash the previous traveller's selection.
  // Set by typing or choosing anything in the open form.
  const [touched, setTouched] = useState(false);
  const { attempt, prompt } = useDiscardGuard({
    isDirty: open && touched,
    onDiscard: () => {
      setTouched(false);
      onClose();
    },
  });

  // Dropped once another form is chosen, so discarding it really discards it.
  const [draft, setDraft] = useState<RoomChangeDraft | undefined>(undefined);
  const openKey = open ? (row?.id ?? "") : null;
  // Starts as closed, so a sheet mounted already open is set up too.
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(null);
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    // A carried selection is already an unsaved change.
    setTouched(openKey !== null && roomDraft !== undefined);
    if (openKey !== null) {
      setDraft(roomDraft);
      setActiveFamily(roomDraft ? "accommodation" : FAMILY_ORDER[0]);
      setSelectedTab(
        roomDraft
          ? "ROOM_PREFERENCE"
          : (tabsForFamily(FAMILY_ORDER[0])[0]?.key ?? null),
      );
    }
  }

  const can = useDepartureCapabilities(role);
  const [impactTarget, setImpactTarget] = useState<HTMLElement | null>(null);

  const tabs = tabsForFamily(activeFamily);

  const booking = useMemo(
    () => bookings.find((b) => b.id === row?.bookingId) ?? null,
    [bookings, row?.bookingId],
  );

  const travellersForBooking = useMemo(
    () => (row ? manifest.filter((r) => r.bookingId === row.bookingId) : []),
    [manifest, row],
  );

  if (!row) return null;

  // Changes already raised for this traveller that are still waiting on someone.
  const pendingByFamily = new Map<DeviationFamily, number>();
  for (const deviation of row.deviations) {
    if (deviation.status !== "REQUESTED" && deviation.status !== "APPROVED") {
      continue;
    }
    const family =
      DEVIATION_BY_TYPE[deviation.deviationType]?.family ?? "accommodation";
    pendingByFamily.set(family, (pendingByFamily.get(family) ?? 0) + 1);
  }

  // Another form replaces this one, so leaving it asks the same question.
  const show = (family: DeviationFamily, next: CustomiseTab | null) => {
    if (family === activeFamily && next === selectedTab) return;
    attempt(() => {
      setTouched(false);
      setDraft(undefined);
      setActiveFamily(family);
      setSelectedTab(next);
    });
  };
  const switchFamily = (family: DeviationFamily) =>
    show(family, tabsForFamily(family)[0]?.key ?? null);
  // A form reports success through `onClose`, which must not ask.
  const saved = () => {
    setTouched(false);
    onClose();
  };

  const common = {
    row,
    departureGroupId,
    open,
    onClose: saved,
    embedded: true as const,
  };

  const activeFamilyMeta = DEVIATION_FAMILY_META[activeFamily];

  const renderTabContent = () => {
    switch (selectedTab) {
      case "EXTRA_NIGHTS":
        return (
          <ExtraNightsDialog {...common} accommodations={accommodations} />
        );
      case "HOTEL_UPGRADE":
        return (
          <HotelUpgradeDialog {...common} accommodations={accommodations} />
        );
      case "MEAL_PLAN":
        return <MealPlanDialog {...common} accommodations={accommodations} />;
      case "ROOMMATE_REQUEST":
        return (
          <RoommateRequestDialog
            {...common}
            groupTravellers={groupTravellers}
          />
        );
      case "OWN_FLIGHT":
        return <OwnFlightDialog {...common} flights={flights} />;
      case "LAND_ONLY":
        return <LandOnlyDialog {...common} flights={flights} />;
      case "CABIN_UPGRADE":
        return <CabinUpgradeDialog {...common} flights={flights} />;
      case "SEAT_PREFERENCE":
        return <SeatPreferenceDialog {...common} flights={flights} />;
      case "EXTENDED_STAY":
        return <ExtendedStayDialog {...common} flights={flights} />;
      case "ITINERARY_OPT_OUT":
        return <ItineraryOptOutDialog {...common} itinerary={itinerary} />;
      case "ITINERARY_ADDITION":
        return <ItineraryAdditionDialog {...common} />;
      case "SERVICE_ADDON":
        return <ServiceAddonDialog {...common} addons={addons} />;
      case "PRIVATE_TRANSFER":
        return <PrivateTransferDialog {...common} transports={transports} />;
      case "PICKUP_POINT":
        return <PickupPointDialog {...common} transports={transports} />;
      case "DOCUMENT_REQUIREMENT":
        return <DocumentRequirementDialog {...common} />;
      case "ASSISTANCE":
        return <AssistanceDialog {...common} />;
      case "OTHER":
        return <OtherDeviationDialog {...common} />;
      case "ROOM_PREFERENCE":
        return (
          <ChangeRoomPreferenceDialog
            booking={booking}
            travellers={travellersForBooking}
            pricing={pricing}
            role={role}
            open={open}
            onClose={saved}
            embedded
            draft={draft}
            onBusyChange={(next) => (saving.current = next)}
            onSaved={onRoomSaved}
          />
        );
      case "ADD_CHARGE":
        return (
          <AddChargeDialog
            row={row}
            departureGroupId={departureGroupId}
            open={open}
            onClose={saved}
            addons={addons}
            embedded
          />
        );
      default:
        return null;
    }
  };

  const tabLabel =
    selectedTab === "ROOM_PREFERENCE"
      ? "Room preference"
      : selectedTab === "ADD_CHARGE"
        ? "Add charge"
        : selectedTab
          ? (DEVIATION_BY_TYPE[selectedTab]?.label ?? "")
          : "";

  return (
    <Sheet guardTyping={false}
      open={open}
      onOpenChange={(next) => !next && !saving.current && attempt()}
    >
      <SheetContent
        onInputCapture={() => setTouched(true)}
        // Pickers, toggles and option cards change the form without an input event.
        onClickCapture={(event) => {
          if (
            (event.target as HTMLElement).closest(
              '[role="checkbox"], [role="option"], [aria-pressed]',
            )
          ) {
            setTouched(true);
          }
        }}
        className="gap-0 overflow-hidden data-[side=right]:w-full data-[side=right]:sm:max-w-[880px] data-[side=right]:xl:max-w-[1140px]">
        {prompt}
        <SheetHeader className={`${UI_STACK.sm} shrink-0 px-5`}>
          <SheetTitle className="pr-10">{say("Customize Traveller")}</SheetTitle>
          <SheetDescription
            render={<div />}
            className={`${UI_ROW.actions} pr-10`}
          >
            <Badge variant="outline" className="max-w-full">
              <span className="truncate">
                {row.fullName} · {row.bookingReference}
              </span>
            </Badge>
            <Badge variant="outline" className="max-w-full bg-primary/10 text-primary">
              <span className="truncate">
                {say(activeFamilyMeta.label)}
                {tabLabel ? ` · ${tabLabel}` : ""}
              </span>
            </Badge>
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          {/* ── Left rail: domain navigation ── */}
          <nav
            aria-label={say("Customisation domains")}
            className="custom-scroll flex shrink-0 gap-1 overflow-x-auto border-b border-border/40 bg-muted/20 p-2 md:w-48 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-r md:border-b-0 md:p-3"
          >
            {FAMILY_ORDER.map((family) => {
              const meta = DEVIATION_FAMILY_META[family];
              const isActive = family === activeFamily;
              const pending = pendingByFamily.get(family);
              return (
                <button
                  key={family}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => switchFamily(family)}
                  className={cn(
                    UI_ROW.default,
                    "shrink-0 rounded-sm px-3 py-2 text-left whitespace-nowrap transition-colors md:w-full",
                    isActive
                      ? `${UI_TEXT.bodyStrong} bg-primary/10 text-primary dark:bg-primary/20`
                      : `${UI_TEXT.bodyMuted} hover:bg-input/50 hover:text-foreground`,
                  )}
                >
                  <meta.Icon className={`${UI_ICON.md} shrink-0`} />
                  {say(meta.label)}
                  {pending ? (
                    <span
                      className={`${UI_TEXT.micro} ${UI_ICON.md} ml-auto flex shrink-0 items-center justify-center rounded-full bg-muted tabular-nums`}
                      title={`${pending} pending`}
                    >
                      {pending}
                      <span className="sr-only">{" "}{say("pending")}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* ── Main column: sub-tabs, then the form with its own footer ── */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="custom-scroll flex shrink-0 overflow-x-auto border-b border-border/40 px-2.5">
              {tabs.map((tab) => {
                const isActive = selectedTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => show(activeFamily, tab.key)}
                    className={cn(
                      "-mb-px shrink-0 border-b-2 px-2 py-2.5 whitespace-nowrap transition-colors",
                      isActive
                        ? `${UI_TEXT.bodyStrong} border-primary`
                        : `${UI_TEXT.bodyMuted} border-transparent hover:border-border hover:text-foreground`,
                    )}
                  >
                    {say(tab.label)}
                  </button>
                );
              })}
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 pt-5">
              <ImpactContext
                value={{
                  target: impactTarget,
                  booking,
                  currency: pricing.currency || "LKR",
                  showFinance: can.viewFinance,
                  cancel: () => attempt(),
                }}
              >
                {selectedTab ? (
                  renderTabContent()
                ) : (
                  <div className={`${UI_STACK.sm} items-center justify-center flex-1 text-center py-8`}>
                    <activeFamilyMeta.Icon className="size-10 text-muted-foreground/40" />
                    <p className={UI_TEXT.bodyMuted}>
                      {say("Select a customisation type above to get started")}
                    </p>
                  </div>
                )}
              </ImpactContext>
            </div>
          </div>

          {/* ── Impact rail: filled by the open form ── */}
          <aside
            ref={setImpactTarget}
            aria-label={say("Booking and price impact")}
            className="custom-scroll hidden w-72 shrink-0 overflow-y-auto border-l border-border/40 px-4 pb-4 xl:block"
          />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default CustomiseTravellerDialog;
