"use client";

import { useTranslations } from "next-intl";
import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type RowSelectionState,
} from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SearchInput from "../ui/search-input";
import { Card } from "../ui/card";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "../ui/context-menu";
import { cn } from "@/lib/utils";
import { useRemembered } from "@/lib/session-memory";
import styles from "./data-table.module.css";
import { TableHeading, type TableHeadingProps } from "./table-heading";

/**
 * Every column header in this codebase is built with `header()` or
 * `sortableHeader()` from `sortable-header.tsx`, both of which stamp a
 * `displayName` of the shape `ColumnHeader(Label)` / `SortableColumnHeader
 * (Label)`. Reading it back out lets the mobile card view below show a
 * real field label for any table's columns without each table having to
 * declare one twice.
 */
function columnLabel<TData>(column: ColumnDef<TData>): string | null {
  const headerDef = column.header;
  if (typeof headerDef === "string") return headerDef;
  if (typeof headerDef === "function") {
    const name = (headerDef as { displayName?: string }).displayName;
    const match = name?.match(/^(?:Sortable)?ColumnHeader\((.*)\)$/);
    if (match) return match[1];
  }
  return null;
}

/**
 * `meta: { align: "right" }` lines a column's heading and cells up on the right;
 * `meta: { pin: "left" | "right" }` keeps it in view while a wide table scrolls
 * sideways. Left-pinned columns must be the first ones, right-pinned the last.
 * The first and last columns are pinned without asking (`withDefaultPins`);
 * `meta: { pin: false }` opts a column out.
 * `meta.className` is applied last; a second pinned column uses it to offset
 * itself by the width of the one to its right.
 */
const columnClass = <TData,>(column: ColumnDef<TData>) => {
  const meta = column.meta as
    | { align?: "right"; pin?: "left" | "right"; className?: string }
    | undefined;
  return cn(
    meta?.align === "right" && "text-right",
    meta?.pin === "right" && "md:sticky md:right-0 md:z-10 md:bg-card",
    meta?.pin === "left" && "md:sticky md:left-0 md:z-10 md:bg-card md:shadow-[1px_0_0_var(--border)]",
    meta?.className,
  );
};

const pinSide = <TData,>(column: ColumnDef<TData>) =>
  (column.meta as { pin?: "left" | "right" | false } | undefined)?.pin;

/**
 * Keeps the record's name and its last column (usually the actions) in view on
 * every table. A leading checkbox column stays together with the name beside it.
 * A side that any column already pins is left as the caller set it.
 */
function withDefaultPins<TData>(columns: ColumnDef<TData>[]): ColumnDef<TData>[] {
  if (columns.length < 3) return columns;
  const hasSide = (side: "left" | "right") =>
    columns.some((column) => pinSide(column) === side);
  const pin = (index: number, side: "left" | "right", className?: string) => {
    const column = result[index];
    if (pinSide(column) !== undefined) return;
    const meta = column.meta as { className?: string } | undefined;
    result[index] = {
      ...column,
      meta: { ...meta, pin: side, className: cn(meta?.className, className) },
    };
  };
  const result = [...columns];
  if (!hasSide("left")) {
    if (columns[0].id === "select") {
      // A fixed width, so the name can sit exactly beside the checkbox.
      pin(0, "left", "md:w-12 md:min-w-12 md:max-w-12 md:shadow-none");
      pin(1, "left", "md:left-12");
    } else {
      pin(0, "left");
    }
  }
  if (!hasSide("right")) pin(columns.length - 1, "right");
  return result;
}

export interface DataTableSort {
  field: string;
  direction: "asc" | "desc";
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData>[];
  /** The full filtered/sorted set — this table paginates it client-side. */
  data: TData[];
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /**
   * Title and buttons above the search box. The buttons fold into a "more"
   * menu on a phone.
   */
  header?: TableHeadingProps;
  /** Anything else that scrolls with the search and filters, below `header`. */
  heading?: React.ReactNode;
  /** Rendered between the search box and the pagination footer. */
  toolbar?: React.ReactNode;
  emptyMessage?: string;
  onRowClick?: (row: TData) => void;
  getRowId?: (row: TData) => string;
  /**
   * Set to find the page again after leaving the screen, with the row last
   * opened marked. Needs `getRowId`.
   */
  memoryKey?: string;
  /**
   * Change this to send the table back to page one — used when a filter,
   * saved view, or sort changes, since the current page number no longer
   * refers to the same rows.
   */
  resetPageToken?: string;
  /** Current sort, used only to put `aria-sort` on the active column header. */
  sort?: DataTableSort;
  /** Column id → the sort field its header drives. */
  sortFieldByColumnId?: Record<string, string>;
  contextMenuContents?: (item: TData) => React.ReactNode | React.ReactNode;
  /**
   * Turns on `rowSelection` state on the underlying table instance. The
   * selection column itself (its checkbox header/cell) is still part of
   * `columns` — this only wires the state up and unlocks `bulkBar`.
   * Requires `getRowId`, so a selection survives a sort, a filter change or
   * a page turn instead of tracking whatever row now sits at that index.
   */
  enableRowSelection?: boolean;
  /** Rendered above the table once at least one row is selected. Requires `enableRowSelection`. */
  bulkBar?: (selected: TData[], clear: () => void) => React.ReactNode;
  /**
   * Makes each row a real keyboard target: focusable, `role="button"`, and
   * Enter/Space trigger `onRowClick` — not just a mouse click.
   */
  rowsAreButtons?: boolean;
  /** `aria-label` for a row, used only when `rowsAreButtons` is set. */
  rowAriaLabel?: (row: TData) => string;
  /** Drops the pagination footer while every row already fits on one page of ten. */
  hidePaginationWhenFits?: boolean;
  /** For a list paged on the server: `data` is then the current page only. */
  serverPagination?: {
    pageIndex: number;
    pageSize: number;
    totalRows: number;
    onPageChange: (pageIndex: number) => void;
  };
}

/**
 * Generic table shell shared across modules (extracted from the Departure
 * Groups table). Search/filter/sort all happen upstream of this component —
 * it receives the already-filtered, already-sorted array and only owns
 * pagination, entirely client-side.
 */
export function DataTable<TData>({
  columns,
  data,
  search,
  onSearchChange,
  searchPlaceholder,
  header,
  heading,
  toolbar,
  emptyMessage,
  onRowClick,
  getRowId,
  memoryKey,
  resetPageToken,
  sort,
  sortFieldByColumnId,
  contextMenuContents,
  enableRowSelection = false,
  bulkBar,
  rowsAreButtons = false,
  rowAriaLabel,
  serverPagination,
  hidePaginationWhenFits = false,
}: DataTableProps<TData>) {
  const t = useTranslations("table");
  const [pagination, setPagination] = useRemembered(
    memoryKey && `${memoryKey}:page`,
    { pageIndex: 0, pageSize: 10 },
  );
  const [openedRowId, setOpenedRowId] = useRemembered<string | null>(
    memoryKey && `${memoryKey}:row`,
    null,
  );
  const pageState = serverPagination
    ? { pageIndex: serverPagination.pageIndex, pageSize: serverPagination.pageSize }
    : pagination;
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const inlineHeaderRef = useRef<HTMLTableSectionElement>(null);
  const bodyViewportRef = useRef<HTMLDivElement>(null);
  const sizingRowRef = useRef<HTMLTableRowElement>(null);
  const [columnWidths, setColumnWidths] = useState<number[]>([]);

  // Adjusting state during render rather than in an effect: React re-runs this
  // component before committing, so there is no extra paint and no cascade.
  const [seenPageToken, setSeenPageToken] = useState(resetPageToken);
  if (resetPageToken !== seenPageToken) {
    setSeenPageToken(resetPageToken);
    if (pagination.pageIndex !== 0) {
      setPagination((previous) => ({ ...previous, pageIndex: 0 }));
    }
  }

  const pinnedColumns = React.useMemo(() => withDefaultPins(columns), [columns]);

  const table = useReactTable({
    data,
    columns: pinnedColumns,
    state: { pagination: pageState, rowSelection },
    onPaginationChange: serverPagination
      ? (updater) =>
          serverPagination.onPageChange(
            (typeof updater === "function" ? updater(pageState) : updater).pageIndex,
          )
      : setPagination,
    manualPagination: !!serverPagination,
    rowCount: serverPagination?.totalRows,
    onRowSelectionChange: enableRowSelection ? setRowSelection : undefined,
    enableRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
  });

  const openRow = onRowClick
    ? (row: TData, id: string) => {
        if (memoryKey) setOpenedRowId(id);
        onRowClick(row);
      }
    : undefined;

  const leafColumns = table.getVisibleLeafColumns();
  const columnIds = JSON.stringify(leafColumns.map((column) => column.id));

  useLayoutEffect(() => {
    const row = sizingRowRef.current;
    if (!row) return;

    // The body table still owns auto layout. Measure its header cells so the
    // sticky header can sit outside the horizontal scroller with matching widths.
    const cells = Array.from(row.cells);
    const measure = () => {
      const widths = cells.map((cell) => cell.getBoundingClientRect().width);
      if (!widths.some(Boolean)) return;
      setColumnWidths((previous) =>
        widths.length === previous.length &&
        widths.every((width, index) => width === previous[index])
          ? previous
          : widths,
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    cells.forEach((cell) => observer.observe(cell));
    return () => observer.disconnect();
  }, [columnIds]);

  useLayoutEffect(() => {
    const scrollArea = scrollAreaRef.current;
    const controls = controlsRef.current;
    const inlineHeader = inlineHeaderRef.current;
    if (!scrollArea || !controls || !inlineHeader) return;

    const measure = () => {
      scrollArea.style.setProperty(
        "--table-controls-height",
        `${controls.offsetHeight}px`,
      );
      scrollArea.style.setProperty(
        "--table-columns-height",
        `${inlineHeader.offsetHeight}px`,
      );
    };

    const observer = new ResizeObserver(measure);
    observer.observe(controls);
    observer.observe(inlineHeader);
    measure();
    return () => observer.disconnect();
  }, []);

  function revealColumnControl(event: React.FocusEvent<HTMLDivElement>) {
    const viewport = event.currentTarget.getBoundingClientRect();
    const target = event.target.getBoundingClientRect();
    const offset =
      target.left < viewport.left
        ? target.left - viewport.left
        : Math.max(0, target.right - viewport.right);

    if (offset !== 0) bodyViewportRef.current?.scrollBy({ left: offset });
  }

  function renderColumnHeadings(semantic: boolean) {
    return table.getHeaderGroups().map((group) => (
      <TableRow key={group.id} className="hover:bg-transparent border-none!">
        {group.headers.map((header) => {
          const sortField = sortFieldByColumnId?.[header.column.id];
          const direction =
            sort?.field === sortField ? sort?.direction : undefined;

          return (
            <TableHead
              key={header.id}
              colSpan={header.colSpan}
              aria-sort={
                semantic && sortField
                  ? direction === "asc"
                    ? "ascending"
                    : direction === "desc"
                      ? "descending"
                      : "none"
                  : undefined
              }
              className={cn(
                "h-11 px-4 text-xs font-medium tracking-tight text-muted-foreground whitespace-nowrap",
                columnClass(header.column.columnDef),
                !semantic &&
                  pinSide(header.column.columnDef) === "right" &&
                  styles.pinnedHeading,
                !semantic &&
                  pinSide(header.column.columnDef) === "left" &&
                  styles.pinnedHeadingStart,
              )}
            >
              {!header.isPlaceholder &&
                flexRender(header.column.columnDef.header, header.getContext())}
            </TableHead>
          );
        })}
      </TableRow>
    ));
  }

  const totalWidth = columnWidths.reduce((total, width) => total + width, 0);
  const totalRows = serverPagination?.totalRows ?? data.length;
  const { pageIndex, pageSize } = table.getState().pagination;

  // Clamp: a page index left over from a longer list would otherwise render an
  // empty table with a "51–60 of 12" footer.
  const lastPageIndex = Math.max(0, Math.ceil(totalRows / pageSize) - 1);
  if (!serverPagination && pageIndex > lastPageIndex) {
    setPagination((previous) => ({ ...previous, pageIndex: lastPageIndex }));
  }

  const startRow = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min((pageIndex + 1) * pageSize, totalRows);

  const selectedIds = Object.keys(rowSelection).filter(
    (id) => rowSelection[id],
  );
  const selectedRows = getRowId
    ? data.filter((row) => selectedIds.includes(getRowId(row)))
    : [];
  const clearSelection = () => setRowSelection({});

  return (
    <Card
      ref={scrollAreaRef}
      className={cn("p-0 bg-card gap-0", styles.card, styles.scrollArea)}
    >
      <div
        ref={controlsRef}
        className={cn(
          "sticky top-0 z-20 rounded-t-md bg-card",
          styles.controls,
        )}
      >
        {(header || heading) && (
          <div className="flex flex-col gap-4 px-6 py-5">
            {header && <TableHeading {...header} />}
            {heading}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 border-b border-border/40">
          <div className="relative min-w-48 flex-1 max-w-lg">
            <SearchInput
              onChange={(e) => {
                onSearchChange(e);
                setPagination((p) => ({ ...p, pageIndex: 0 }));
              }}
              placeholder={searchPlaceholder ?? t("search")}
              value={search}
            />
          </div>
          {toolbar}
        </div>
        {enableRowSelection && selectedRows.length > 0 && bulkBar && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-primary/5 border-b border-border/40">
            <span className="text-xs font-semibold text-primary">
              {t("selected", { count: selectedRows.length })}
            </span>
            {bulkBar(selectedRows, clearSelection)}
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto text-muted-foreground"
              onClick={clearSelection}
            >
              <X /> Clear
            </Button>
          </div>
        )}
        <Table
          role="presentation"
          className={cn(
            "table-fixed border-collapse text-left",
            styles.headerTrack,
          )}
          style={
            columnWidths.length === leafColumns.length
              ? ({
                  width: totalWidth,
                  "--table-width": `${totalWidth}px`,
                } as React.CSSProperties)
              : undefined
          }
          containerProps={{
            className: cn("border-b border-border/40", styles.stickyColumns),
            onFocus: revealColumnControl,
          }}
        >
          <colgroup>
            {leafColumns.map((column, index) => (
              <col key={column.id} style={{ width: columnWidths[index] }} />
            ))}
          </colgroup>
          <TableHeader className="bg-card">
            {renderColumnHeadings(false)}
          </TableHeader>
        </Table>
      </div>
      {/* Mobile: one card per row instead of a horizontally-scrolling table.
          The first non-selection column is the row's identity (name, code,
          …) and renders large; every other visible column renders as a
          label/value line below it, using the same cells the desktop table
          renders — no per-table config needed. */}
      <div className="flex flex-col divide-y divide-border/40 md:hidden">
        {table.getRowModel().rows.length ? (
          table.getRowModel().rows.map((row) => {
            const cells = row
              .getVisibleCells()
              .filter((cell) => cell.column.id !== "select");
            const [primary, ...others] = cells;
            if (!primary) return null;
            // The row menu sits in the card's corner, not on a line of its own.
            const menu = others.find((cell) => cell.column.id === "actions");
            const rest = others.filter((cell) => cell !== menu);

            return (
              <div
                key={row.id}
                role={onRowClick ? "button" : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={
                  openRow ? () => openRow(row.original, row.id) : undefined
                }
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        // Keys pressed on a link or menu button inside the card are its own.
                        if (event.target !== event.currentTarget) return;
                        event.preventDefault();
                        openRow?.(row.original, row.id);
                      }
                    : undefined
                }
                className={cn(
                  "relative flex flex-col gap-2.5 px-4 py-4",
                  row.id === openedRowId && "bg-muted/60",
                  onRowClick &&
                    "cursor-pointer hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring transition-colors",
                )}
              >
                {menu && (
                  <div className="absolute top-2 right-2">
                    {flexRender(menu.column.columnDef.cell, menu.getContext())}
                  </div>
                )}
                <div className={cn("text-sm font-medium text-foreground", menu && "pr-10")}>
                  {flexRender(
                    primary.column.columnDef.cell,
                    primary.getContext(),
                  )}
                </div>
                {rest.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {rest.map((cell) => {
                      const label = columnLabel(cell.column.columnDef);
                      // Long content reads better across the whole card.
                      const stacked = (
                        cell.column.columnDef.meta as
                          | { mobile?: "stack" }
                          | undefined
                      )?.mobile === "stack";
                      if (stacked) {
                        return (
                          <div key={cell.id} className="text-xs text-foreground">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={cell.id}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          {label && (
                            <span className="text-muted-foreground shrink-0">
                              {label}
                            </span>
                          )}
                          <span className="text-foreground min-w-0 text-right">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            {emptyMessage ??
              (search
                ? t("noMatch", { search })
                : t("noResults"))}
          </div>
        )}
      </div>
      <div className="hidden min-w-0 md:block">
        <Table
          className="w-full text-left border-collapse"
          containerProps={{
            ref: bodyViewportRef,
            className: cn("no-scrollbar", styles.bodyScroller),
          }}
        >
          <TableHeader ref={inlineHeaderRef} className={styles.inlineHeader}>
            {renderColumnHeadings(true)}
          </TableHeader>
          <TableHeader className={cn("[&_tr]:border-0", styles.sizingHeader)}>
            <TableRow ref={sizingRowRef} className="border-0">
              {leafColumns.map((column) => {
                const label = columnLabel(column.columnDef);
                const sortField = sortFieldByColumnId?.[column.id];

                return (
                  <TableHead
                    key={column.id}
                    scope="col"
                    className="h-0 px-4 py-0"
                    aria-sort={
                      !sortField
                        ? undefined
                        : sort?.field === sortField
                          ? sort.direction === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                    }
                  >
                    <span className="sr-only">{label ?? column.id}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "block h-0 overflow-hidden whitespace-nowrap text-sm font-medium tracking-tight",
                        sortField && "pr-5",
                      )}
                    >
                      {label}
                    </span>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/20 border-t-transparent">
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => {
                const rowProps = rowsAreButtons
                  ? {
                      tabIndex: 0,
                      role: "button" as const,
                      "aria-label": rowAriaLabel?.(row.original),
                      onKeyDown: (event: React.KeyboardEvent) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        // Only when the row itself has focus — a checkbox or
                        // menu inside it handles its own keys.
                        if (event.target !== event.currentTarget) return;
                        event.preventDefault();
                        openRow?.(row.original, row.id);
                      },
                    }
                  : {};

                return (
                  <ContextMenu key={row.id}>
                    <ContextMenuTrigger
                      key={row.id}
                      render={
                        <TableRow
                          key={row.id}
                          className={cn(
                            onRowClick
                              ? "hover:bg-muted/80 group hover:cursor-pointer transition-colors duration-200"
                              : "hover:bg-muted/80",
                            rowsAreButtons &&
                              "data-[state=selected]:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                          )}
                          aria-current={
                            row.id === openedRowId ? "true" : undefined
                          }
                          data-state={
                            row.id === openedRowId ||
                            (enableRowSelection && row.getIsSelected())
                              ? "selected"
                              : undefined
                          }
                          onClick={
                            onRowClick
                              ? () => openRow?.(row.original, row.id)
                              : undefined
                          }
                          {...rowProps}
                        />
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            "px-4 py-5 align-middle whitespace-nowrap",
                            columnClass(cell.column.columnDef),
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </ContextMenuTrigger>
                    {contextMenuContents && (
                      <ContextMenuContent>
                        {typeof contextMenuContents === "function"
                          ? contextMenuContents(row.original)
                          : contextMenuContents}
                      </ContextMenuContent>
                    )}
                  </ContextMenu>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-32 text-center text-muted-foreground"
                >
                  {emptyMessage ??
                    (search
                      ? t("noMatch", { search })
                      : t("noResults"))}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {!(hidePaginationWhenFits && totalRows <= Math.min(pageSize, 10)) && (
      <div
        className={cn(
          "flex items-center justify-end px-4 py-2.5 bg-muted/20 border-t border-border/40 text-xs text-muted-foreground",
          styles.pagination,
        )}
      >
        <div className="flex items-center gap-2">
          {search && (
            <span className="text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded font-medium">
              {t("filtered")}
            </span>
          )}

          {!serverPagination && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="me-2"
              render={
                <Button variant="ghost">
                  {t("rows", { count: pageSize })} <ChevronDown />
                </Button>
              }
            />
            <DropdownMenuContent
              side="top"
              align="end"
              sideOffset={4}
              className="w-20 p-1 space-y-1"
            >
              {[5, 10, 20, 50, 100].map((size) => (
                <DropdownMenuItem selected={table.getState().pagination.pageSize === size}
                  key={size}
                  onClick={() =>
                    setPagination({ pageIndex: 0, pageSize: size })
                  }
                >
                  {size}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          )}

          <div className="flex items-center justify-between sm:justify-end gap-3 text-sm">
            <span className="font-medium text-foreground min-w-17.5 text-end tabular-nums">
              {t("range", { start: startRow, end: endRow, total: totalRows })}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="bg-transparent! border-none!"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                title={t("previous")}
                aria-label={t("previous")}
              >
                <ChevronLeft className="size-4 rtl:rotate-180" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="bg-transparent! border-none!"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                title={t("next")}
                aria-label={t("next")}
              >
                <ChevronRight className="size-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        </div>
      </div>
      )}
    </Card>
  );
}
