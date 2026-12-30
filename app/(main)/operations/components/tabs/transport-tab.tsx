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
import { TriangleAlert } from "lucide-react";

import { supplierStatusTone } from "@/lib/data/operations/operations";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { useOperations } from "../../operations-store";
import type { OperationsTransportItem } from "../../types";
import {
  TRANSPORT_QUEUE_VIEWS,
  filterTransportQueue,
  type TransportQueueViewId,
} from "../../transport-queue";
import {
  SUPPLIER_STATUS_LABELS,
  daysRemainingLabel,
  formatDateTime,
} from "../../utils";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

/** Real transport operations across every live group — pickup risk,
 *  capacity mismatches and missing driver contacts, all in one queue. */
const TransportTab = ({ initialView }: { initialView: string | null }) => {
  const router = useRouter();
  const { snapshot } = useOperations();
  const [searchInput, setSearchInput] = useState("");
  const search = useDeferredValue(searchInput);

  const { filters, setFilter, clearFilters } = useTableFilters("transport", { view: initialView ?? "ALL" }, initialView !== null);
  const view = filters.view as TransportQueueViewId;

  const filtered = useMemo(
    () => filterTransportQueue(snapshot.transports, { view, search }),
    [snapshot.transports, view, search],
  );

  const sorted = useMemo(
    () =>
      [...filtered].sort(
        (a, b) =>
          b.warnings.length - a.warnings.length ||
          a.daysUntilDeparture - b.daysUntilDeparture,
      ),
    [filtered],
  );

  const columns: ColumnDef<OperationsTransportItem>[] = [
    {
      id: "group",
      header: header("Group"),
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
        <span className={UI_TEXT.body}>
          {row.original.routeLabel}
        </span>
      ),
    },
    {
      id: "supplier",
      header: header("Supplier"),
      cell: ({ row }) => (
        <span className={UI_TEXT.body}>
          {row.original.supplierName ?? "—"}
        </span>
      ),
    },
    {
      id: "vehicle",
      header: header("Vehicle"),
      cell: ({ row }) => (
        <span className={UI_TEXT.figure}>
          {row.original.vehicleCapacity ?? "—"} seats /{" "}
          {row.original.passengerCount ?? "—"} pax
        </span>
      ),
    },
    {
      id: "pickup",
      header: header("Pickup Date / Time"),
      cell: ({ row }) => (
        <span className={UI_TEXT.body}>
          {formatDateTime(row.original.pickupAt)}
        </span>
      ),
    },
    {
      id: "driver",
      header: header("Driver"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.body}>
            {row.original.driverName ?? "—"}
          </span>
          <span className={`${UI_TEXT.caption} tabular-nums`}>
            {row.original.driverPhone ?? "No contact"}
          </span>
        </div>
      ),
    },
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={UI_STACK.xs}>
            <ToneBadge
              tone={supplierStatusTone(item.status)}
              label={SUPPLIER_STATUS_LABELS[item.status] ?? item.status}
            />
            {item.warnings.map((w, i) => (
              <span
                key={i}
                className={cn(
                  "flex items-start gap-1 text-[11px]",
                  TONE_TEXT.warning,
                )}
              >
                <TriangleAlert className="size-3 shrink-0 mt-0.5" /> {w}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      id: "actions",
      meta: { pin: "right" },
      header: header(""),
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            router.push(
              `/departure-groups/${row.original.groupId}?tab=transport`,
            );
          }}
        >
          Open
        </Button>
      ),
      enableSorting: false,
    },
  ];

  return (
    <div className={UI_STACK.card}>
      <DataTable
        heading={<SectionHeading title="Transport Routes" />}
        columns={columns}
        data={sorted}
        search={search}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search group, route, supplier…"
        toolbar={
          <FilterMenu
            groups={[
              { key: "view", label: "View", value: filters.view, options: TRANSPORT_QUEUE_VIEWS.filter((v) => v.id !== "ALL").map((v) => ({ value: v.id, label: v.label })) },
            ]}
            onChange={(key, value) => setFilter(key, value)}
            onClear={clearFilters}
          />
        }
        resetPageToken={`${view}-${search}`}
        emptyMessage="No transport routes match this view."
      />
    </div>
  );
};

export default TransportTab;
