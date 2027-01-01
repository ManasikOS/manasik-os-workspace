"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { ChevronRight, Search } from "lucide-react";
import React, { useMemo, useState } from "react";

import { EmptyState } from "../../components/status-badges";
import type { DepartureGroupBooking } from "../../types";
import { formatDate, formatLedgerAmount, initialsOf } from "../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { UI_DIALOG, UI_ICON, UI_TEXT } from "@/design-tokens";

interface SelectBookingDialogProps {
  title: string;
  description: string;
  bookings: DepartureGroupBooking[];
  currency: string;
  /** The server's overdue decision, so the picker and the ledger agree. */
  overdueBookingIds: ReadonlySet<string>;
  /** Show the balance and due date on each row. */
  showBalance?: boolean;
  open: boolean;
  onSelect: (bookingId: string) => void;
  onClose: () => void;
}

/**
 * Picks which booking an action applies to.
 *
 * Money is owed by a specific family, so a header-level "Record Payment" has to
 * ask which one rather than guess — picking the largest debtor, or the first
 * row, silently puts the operator in the wrong booking. Searchable because a
 * full group is forty-odd bookings and scrolling for a surname is not a plan.
 */
const SelectBookingDialog = ({
  title,
  description,
  bookings,
  currency,
  overdueBookingIds,
  showBalance = true,
  open,
  onSelect,
  onClose,
}: SelectBookingDialogProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [search, setSearch] = useState("");

  // The picker stays mounted between opens, and it is reused for both "record a
  // payment" and "send a reminder" — reopening it filtered by the last search
  // hides bookings the operator has not ruled out.
  useResetOnOpen(open, "", () => {
    setSearch("");
  });

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matched = needle
      ? bookings.filter((booking) =>
          [
            booking.bookingReference,
            booking.primaryContactName,
            booking.primaryContactPhone,
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle),
        )
      : bookings;

    // Largest balance first: the operator is usually here to chase the biggest
    // one, but they can still see and pick any of them.
    return [...matched].sort(
      (a, b) => b.outstandingBalance - a.outstandingBalance,
    );
  }, [bookings, search]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.lg}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {bookings.length > 6 && (
          <InputGroup className="shadow-xs">
            <InputGroupAddon>
              <InputGroupText>
                <Search className={UI_ICON.mdMuted} />
              </InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
            data-no-guard
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={say("Search name, reference or phone…")}
              autoFocus
            />
          </InputGroup>
        )}

        {rows.length === 0 ? (
          <EmptyState title={say("No bookings match that search")} />
        ) : (
          <div className="max-h-96 divide-y divide-border/60 overflow-y-auto custom-scroll">
            {rows.map((booking) => {
              const overdue = overdueBookingIds.has(booking.id);
              return (
                <button
                  key={booking.id}
                  type="button"
                  className="group flex w-full cursor-pointer items-center gap-3 px-2.5 py-2.5 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                  onClick={() => onSelect(booking.id)}
                >
                  <div
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                  >
                    {initialsOf(booking.primaryContactName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`${UI_TEXT.body} truncate`}>
                      {booking.primaryContactName}
                    </p>
                    <p className={`${UI_TEXT.caption} tabular-nums truncate`}>
                      {booking.bookingReference} · {booking.travellerCount}{" "}
                      {say("traveller")}{booking.travellerCount === 1 ? "" : "s"}
                    </p>
                  </div>

                  {showBalance && (
                    <div className="shrink-0 text-right tabular-nums">
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          booking.outstandingBalance > 0
                            ? "text-destructive"
                            : TONE_TEXT.success,
                        )}
                      >
                        {formatLedgerAmount(booking.outstandingBalance, currency)}
                      </p>
                      <p
                        className={cn(
                          UI_TEXT.caption,
                          overdue && TONE_TEXT.warning,
                        )}
                      >
                        {booking.outstandingBalance <= 0
                          ? say("Paid in full")
                          : booking.nextDueAt
                            ? td("dueOn", { label: say(overdue ? "Overdue ·" : "Due"), date: formatDate(booking.nextDueAt, locale) })
                            : say("No due date")}
                      </p>
                    </div>
                  )}

                  <ChevronRight
                    aria-hidden="true"
                    className={cn(
                      UI_ICON.mdMuted,
                      "shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
                    )}
                  />
                </button>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SelectBookingDialog;
