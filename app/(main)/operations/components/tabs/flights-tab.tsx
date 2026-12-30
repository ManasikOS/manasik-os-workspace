"use client";

import { ToneBadge } from "@/components/ui/tone-badge";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import type { ColumnDef } from "@tanstack/react-table";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useDeferredValue, useMemo, useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { Button } from "@/components/ui/button";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";

import { isSupplierConfirmed } from "@/lib/data/operations/operations-status";

import { useOperations } from "../../operations-store";
import type { FlightRiskState, OperationsFlightItem } from "../../types";
import { daysRemainingLabel, formatDateTime } from "../../utils";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const RISK_TONE: Record<
  FlightRiskState,
  "success" | "warning" | "danger" | "info"
> = {
  OK: "success",
  AT_RISK: "warning",
  OVERDUE: "danger",
  NAME_MISMATCH: "danger",
  SEATS_SHORT: "warning",
};

const RISK_LABEL: Record<FlightRiskState, string> = {
  OK: "OK",
  AT_RISK: "Ticketing Deadline Risk",
  OVERDUE: "Overdue",
  NAME_MISMATCH: "Name Mismatch",
  SEATS_SHORT: "Seats Short",
};

const VIEW_OPTIONS: { value: "ANY_RISK" | "CONFIRMED" | FlightRiskState; label: string }[] = [
  { value: "ANY_RISK", label: "Any risk" },
  { value: "CONFIRMED", label: "Flights Confirmed" },
  { value: "AT_RISK", label: "Ticketing Deadline Risk" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "NAME_MISMATCH", label: "Passenger Name Mismatch" },
  { value: "SEATS_SHORT", label: "Seats Short" },
];

/**
 * The cross-group flight risk queue. Route detail and transit legs stay on
 * the Departure Group's own Flights tab — this view is exception-only.
 */
const FlightsTab = ({ initialView }: { initialView: string | null }) => {
  const router = useRouter();
  const { snapshot, can } = useOperations();
  const { filters, setFilter, clearFilters } = useTableFilters("flights", { view: initialView ?? "ALL" }, initialView !== null);
  const view = filters.view;
  const [searchInput, setSearchInput] = useState("");
  const search = useDeferredValue(searchInput);

  const filtered = useMemo(() => {
    const byView =
      view === "ALL"
        ? snapshot.flights
        : view === "ANY_RISK"
          ? snapshot.flights.filter((f) => f.riskState !== "OK")
          : view === "CONFIRMED"
          ? snapshot.flights.filter((f) => isSupplierConfirmed({ serviceKind: "FLIGHT", status: f.status }))
          : snapshot.flights.filter((f) => f.issues.some((issue) => issue.kind === view));
    if (!search.trim()) return byView;
    const q = search.trim().toLowerCase();
    return byView.filter(
      (f) =>
        f.groupName.toLowerCase().includes(q) ||
        f.airline.toLowerCase().includes(q) ||
        (f.pnr ?? "").toLowerCase().includes(q) ||
        (f.flightNumber ?? "").toLowerCase().includes(q),
    );
  }, [snapshot.flights, view, search]);

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) => a.daysUntilDeparture - b.daysUntilDeparture),
    [filtered],
  );

  const columns: ColumnDef<OperationsFlightItem>[] = [
    {
      id: "group",
      header: header("Departure Group"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.bodyStrong}>
            {row.original.groupName}
          </span>
          <span className={UI_TEXT.caption}>
            {daysRemainingLabel(row.original.daysUntilDeparture)}
          </span>
        </div>
      ),
    },
    {
      id: "route",
      header: header("Route"),
      cell: ({ row }) => (
        <span className={UI_TEXT.figure}>
          {row.original.originAirportCode} →{" "}
          {row.original.destinationAirportCode}
        </span>
      ),
    },
    {
      id: "airline",
      header: header("Airline"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.body}>
            {row.original.airline}
          </span>
          <span className={`${UI_TEXT.caption} tabular-nums`}>
            {row.original.flightNumber ?? "—"}
          </span>
        </div>
      ),
    },
    {
      id: "pnr",
      header: header("PNR"),
      cell: ({ row }) => (
        <span className={UI_TEXT.figure}>
          {row.original.pnr ?? "—"}
        </span>
      ),
    },
    {
      id: "seats",
      header: header("Seats Held / Ticketed"),
      cell: ({ row }) => (
        <span className={UI_TEXT.figure}>
          {row.original.seatsHeld} held / {row.original.seatsTicketed} ticketed
        </span>
      ),
    },
    {
      id: "deadline",
      header: header("Ticketing Deadline"),
      cell: ({ row }) => (
        <span className={UI_TEXT.body}>
          {formatDateTime(row.original.ticketingDeadline)}
        </span>
      ),
    },
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => (
        <div className={`${UI_STACK.xs} items-start`}>
          {!isSupplierConfirmed({ serviceKind: "FLIGHT", status: row.original.status }) && (
            <ToneBadge tone="warning" label="Not confirmed" />
          )}
          {row.original.issues.map((issue) => (
            <ToneBadge key={issue.kind} tone={RISK_TONE[issue.kind]} label={RISK_LABEL[issue.kind]} />
          ))}
          {row.original.issues.length === 0 &&
            isSupplierConfirmed({ serviceKind: "FLIGHT", status: row.original.status }) && (
              <ToneBadge tone="success" label="Confirmed" />
            )}
        </div>
      ),
    },
    {
      id: "issue",
      header: header("Issue"),
      cell: ({ row }) => (
        <span className={`${UI_TEXT.meta} max-w-56 block`}>
          {row.original.issueLabel ?? "—"}
        </span>
      ),
    },
    {
      id: "actions",
      meta: { pin: "right" },
      header: header(""),
      cell: ({ row }) => (
        <div className={UI_ROW.tight}>
          {can.viewPilgrimContactDetails && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                router.push(`/flights-tickets/${row.original.id}`);
              }}
            >
              Manifest
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              router.push(
                `/departure-groups/${row.original.groupId}?tab=flights`,
              );
            }}
          >
            Open Flight
          </Button>
        </div>
      ),
      enableSorting: false,
    },
  ];

  return (
    <div className={UI_STACK.card}>
      <DataTable
        heading={<SectionHeading title="Flights & Tickets" />}
        columns={columns}
        data={sorted}
        search={search}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search group, airline, PNR, flight number…"
        toolbar={
          <FilterMenu
            groups={[
              { key: "view", label: "View", value: filters.view, options: VIEW_OPTIONS },
            ]}
            onChange={(key, value) => setFilter(key, value)}
            onClear={clearFilters}
          />
        }
        resetPageToken={`${view}-${search}`}
        emptyMessage="No flights match this view."
      />
    </div>
  );
};

export default FlightsTab;
