"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { plural } from "@/lib/copilot/sales/format";
import SectionHeading from "@/components/shared/section-heading";
import { TableHeading } from "@/components/data-table/table-heading";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  ChevronDown,
  FileText,
  Hash,
  Loader2,
  MoreHorizontal,
  Plus,
  Upload,
  UserCog,
} from "lucide-react";
import React, { useState, useTransition } from "react";

import {
  EmptyState,
  SupplierStatusBadge,
} from "../../../components/status-badges";
import type {
  DepartureGroupManifestRow,
  DepartureGroupTransport,
  PilgrimDeviation,
} from "../../../types";
import { formatDateTime, formatExactCurrency } from "../../../utils";
import { markTransportConfirmedAction } from "../../../actions";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import MountWhenOpened from "../../../components/mount-when-opened";
import { toggleRowDetails } from "../../../components/toggle-row-details";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadAddEditTransportDialog = () =>
  import("../add-edit-transport-dialog");
const AddEditTransportDialog = lazyDialog(loadAddEditTransportDialog);
const loadTransportConfirmationDialog = () =>
  import("../transport-confirmation-dialog");
const TransportConfirmationDialog = lazyDialog(loadTransportConfirmationDialog);
const loadTransportReferenceDialog = () =>
  import("../transport-reference-dialog");
const TransportReferenceDialog = lazyDialog(loadTransportReferenceDialog);

interface TransportTabProps {
  recordIds?: string[];
  groupId: string;
  transports: DepartureGroupTransport[];
  manifest: DepartureGroupManifestRow[];
  role: StaffRole;
}

const VEHICLE_LABELS: Record<string, string> = {
  COACH: "Coach",
  VAN: "Van",
  PRIVATE_CAR: "Private car",
  TRAIN: "Train",
  OTHER: "Other",
};

function Detail({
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
      <span className={`text-sm text-foreground ${mono ? "tabular-nums" : ""}`}>
        {value}
      </span>
    </div>
  );
}

/**
 * Routes carry no sequence of their own, so the trip order is read from the
 * standard route names. Anything else keeps its place after them.
 */
const TRIP_STAGES = [/arrival/i, /ziyara/i, /intercity/i, /departure/i];

function tripStage(transport: DepartureGroupTransport): number {
  const stage = TRIP_STAGES.findIndex((name) =>
    name.test(transport.routeLabel),
  );
  return stage === -1 ? TRIP_STAGES.length : stage;
}

/** One route: name and actions, then who and what. The rest sits in a drawer. */
function RouteRow({
  transport,
  canManage,
  confirming,
  next,
  onConfigure,
  onReference,
  onUpload,
  onConfirm,
}: {
  transport: DepartureGroupTransport;
  canManage: boolean;
  confirming: boolean;
  /** The first route still to arrange; its button is the one that stands out. */
  next: boolean;
  onConfigure: () => void;
  onReference: () => void;
  onUpload: () => void;
  onConfirm: () => void;
}) {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const vehicle = [
    say(VEHICLE_LABELS[transport.vehicleType]),
    transport.vehicleCapacity ? td("seats", { count: transport.vehicleCapacity }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const confirmable = !["CONFIRMED", "CANCELLED", "COMPLETED"].includes(
    transport.status,
  );

  return (
    <li
      className="relative -mx-2 cursor-pointer rounded-sm px-2 py-3 transition-colors hover:bg-muted/30"
      onClick={toggleRowDetails}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`min-w-0 ${canManage ? "max-sm:pr-10" : ""}`}>
          <h3 className={UI_TEXT.bodyStrong}>
            {transport.routeLabel}
          </h3>
          <p className={UI_TEXT.meta}>
            {transport.origin} → {transport.destination}
          </p>
        </div>
        <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between sm:ml-auto">
          <SupplierStatusBadge value={transport.status} />
          {canManage && (
            <>
              <Button
                variant={next ? "secondary" : "ghost"}
                size="sm"
                className="max-sm:border max-sm:border-border"
                onClick={onConfigure}
              >
                {say("Configure")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="max-sm:absolute max-sm:top-2 max-sm:right-0"
                      aria-label={td("moreFor", { name: transport.routeLabel })}
                    >
                      {confirming ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <MoreHorizontal />
                      )}
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="min-w-52">
                  <DropdownMenuItem onClick={onConfigure}>
                    <UserCog />{" "}{say("Assign supplier")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={onReference}>
                    <Hash />{" "}{say("Add reference")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={onUpload}>
                    <Upload />{" "}{say("Upload confirmation")}
                  </DropdownMenuItem>
                  {confirmable && (
                    <DropdownMenuItem disabled={confirming} onClick={onConfirm}>
                      <CheckCircle2 />{" "}{say("Mark confirmed")}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      <details className="group/route mt-1">
        <summary className={`${UI_TEXT.meta} cursor-pointer list-none rounded-sm focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden`}>
          <span className={UI_ROW.tight}>
            {[vehicle, transport.supplierName, transport.driverName]
              .filter(Boolean)
              .join(" · ")}
            <ChevronDown
              aria-hidden="true"
              className="size-3.5 shrink-0 transition-transform group-open/route:rotate-180"
            />
          </span>
          {transport.notes && (
            <span className="block truncate group-open/route:whitespace-normal">
              {transport.notes}
            </span>
          )}
        </summary>
        <div
          data-drawer
          className="mt-3 grid cursor-auto grid-cols-2 gap-3 md:grid-cols-4"
        >
          <Detail
            label={say("Supplier / broker")}
            value={transport.supplierName ?? "Not assigned"}
          />
          <Detail
            label={say("Booking reference")}
            value={transport.bookingReference ?? "—"}
            mono
          />
          <Detail
            label={say("Passengers assigned")}
            value={transport.passengerCount ?? "—"}
            mono
          />
          <Detail label={say("Pickup")} value={formatDateTime(transport.pickupAt, locale)} />
          <Detail
            label={say("Pickup location")}
            value={transport.pickupLocation ?? "—"}
          />
          <Detail
            label={say("Driver")}
            value={
              transport.driverName
                ? [transport.driverName, transport.driverPhone]
                    .filter(Boolean)
                    .join(" · ")
                : "Not assigned"
            }
          />
          <Detail
            label={say("Coordinator")}
            value={
              transport.coordinatorName
                ? [transport.coordinatorName, transport.coordinatorPhone]
                    .filter(Boolean)
                    .join(" · ")
                : "Not assigned"
            }
          />
          {transport.internalCost !== null && (
            <Detail
              label={say("Internal cost")}
              value={formatExactCurrency(transport.internalCost)}
              mono
            />
          )}
          <Detail
            label={say("Confirmation")}
            value={
              transport.confirmationUrl ? (
                <a
                  href={transport.confirmationUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <FileText className={UI_ICON.sm} /> {say("View confirmation")}
                </a>
              ) : (
                "Not uploaded"
              )
            }
          />
        </div>
      </details>
    </li>
  );
}

/**
 * Every transport requirement copied from the Package Template appears here as
 * a live execution row — a route with a supplier, a vehicle, a driver and a
 * pickup time, not a policy statement.
 */
const TransportTab = ({
  recordIds,
  groupId,
  transports,
  manifest,
  role,
}: TransportTabProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isConfirming, startConfirming] = useTransition();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const [transportDialog, setTransportDialog] = useState<
    | { mode: "add" }
    | { mode: "edit"; transport: DepartureGroupTransport }
    | null
  >(null);
  const [referenceTransport, setReferenceTransport] =
    useState<DepartureGroupTransport | null>(null);
  const [confirmationTransport, setConfirmationTransport] =
    useState<DepartureGroupTransport | null>(null);

  const visibleRoutes = (
    recordIds
      ? transports.filter((route) => recordIds.includes(route.id))
      : [...transports]
  ).sort((a, b) => tripStage(a) - tripStage(b));
  const confirmed = transports.filter(
    (transport) =>
      transport.status === "CONFIRMED" || transport.status === "COMPLETED",
  ).length;
  const unrequested = visibleRoutes.filter(
    (route) => route.status === "NOT_REQUESTED",
  );

  const markConfirmed = (transport: DepartureGroupTransport) => {
    setConfirmingId(transport.id);
    startConfirming(async () => {
      const result = await markTransportConfirmedAction({
        id: transport.id,
        departureGroupId: groupId,
      });
      setConfirmingId(null);

      if (!result.ok) {
        toast.add({
          title: say("Could not confirm route"),
          description: result.error,
        });
        return;
      }

      toast.add({
        title: say("Transport route confirmed"),
        description: result.routeLabel,
      });
    });
  };

  return (
    <div className={UI_STACK.page}>
      <MountWhenOpened open={transportDialog !== null}>
        <AddEditTransportDialog
          transport={
            transportDialog?.mode === "edit" ? transportDialog.transport : null
          }
          departureGroupId={groupId}
          role={role}
          open={transportDialog !== null}
          onOpenChange={(open) => {
            if (!open) setTransportDialog(null);
          }}
        />
      </MountWhenOpened>
      <MountWhenOpened open={referenceTransport !== null}>
        <TransportReferenceDialog
          transport={referenceTransport}
          departureGroupId={groupId}
          open={referenceTransport !== null}
          onClose={() => setReferenceTransport(null)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={confirmationTransport !== null}>
        <TransportConfirmationDialog
          transport={confirmationTransport}
          departureGroupId={groupId}
          open={confirmationTransport !== null}
          onClose={() => setConfirmationTransport(null)}
        />
      </MountWhenOpened>

      <Card className="gap-2">
        <TableHeading
          title={say("Transport routes")}
          actions={[
            can.manageTransport && {
              label: say("Add Transport Route"),
              icon: <Plus />,
              variant: "outline",
              size: "sm",
              className: "border border-dashed border-border shadow-none",
              onSelect: () => setTransportDialog({ mode: "add" }),
            },
          ]}
        />
        <p className={UI_TEXT.meta}>
          <strong className="tabular-nums text-foreground">{confirmed}</strong>{" "}
          {say("of")}{" "}{transports.length}{" "}{say("routes confirmed.")}
          {unrequested.length > 0 && ` ${td("notRequested", { count: unrequested.length })}`}{" "}
          {say("Routes are copied from the Package Template and belong to this group once created.")}
        </p>

        {visibleRoutes.length === 0 ? (
          <EmptyState
            icon={<Bus className="size-6" />}
            title={say("No transport routes copied")}
            description={say("Transport requirements from the Package Template become execution rows here.")}
          />
        ) : (
          <ul className="divide-y divide-border/60">
            {visibleRoutes.map((transport) => (
              <RouteRow
                key={transport.id}
                transport={transport}
                canManage={can.manageTransport}
                confirming={isConfirming && confirmingId === transport.id}
                next={unrequested[0]?.id === transport.id}
                onConfigure={() =>
                  setTransportDialog({ mode: "edit", transport })
                }
                onReference={() => setReferenceTransport(transport)}
                onUpload={() => setConfirmationTransport(transport)}
                onConfirm={() => markConfirmed(transport)}
              />
            ))}
          </ul>
        )}
      </Card>

      {/* Transport deviations */}
      {(() => {
        const TRANSPORT_DEV_TYPES = new Set([
          "PRIVATE_TRANSFER",
          "PICKUP_POINT",
        ]);
        const transportDevs: {
          pilgrimName: string;
          deviation: PilgrimDeviation;
        }[] = [];
        for (const row of manifest) {
          for (const d of row.deviations) {
            if (
              TRANSPORT_DEV_TYPES.has(d.deviationType) &&
              d.status !== "DECLINED" &&
              d.status !== "CANCELLED"
            ) {
              transportDevs.push({ pilgrimName: row.fullName, deviation: d });
            }
          }
        }

        if (transportDevs.length === 0) return null;

        return (
          <Card className="gap-4">
            <SectionHeading
              title={say("Transport deviations")}
              act={
                <span className={UI_TEXT.meta}>
                  {transportDevs.length}{" "}{say("deviation")}
                  {transportDevs.length === 1 ? "" : "s"}
                </span>
              }
            />
            <div className="flex flex-col divide-y divide-border/20">
              {transportDevs.map(({ pilgrimName, deviation }) => (
                <div
                  key={deviation.id}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className={UI_TEXT.body}>{pilgrimName}</p>
                    <p className={UI_TEXT.caption}>
                      {deviation.deviationType.replace(/_/g, " ")} —{" "}
                      {deviation.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {deviation.blocksDeparture && (
                      <AlertTriangle
                        className={`size-3.5 ${TONE_TEXT.warning}`}
                      />
                    )}
                    <Badge
                      className={`text-xs ${
                        deviation.status === "REQUESTED"
                          ? TONE_CLASS.warning
                          : deviation.status === "APPROVED"
                            ? TONE_CLASS.info
                            : TONE_CLASS.success
                      }`}
                    >
                      {deviation.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );
      })()}
    </div>
  );
};

export default TransportTab;
