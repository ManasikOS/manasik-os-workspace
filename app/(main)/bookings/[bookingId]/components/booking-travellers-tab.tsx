"use client";

import { useState } from "react";
import { Plus, UserRound, X } from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { UI_ICON, UI_ROW, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type { TravellerRelationshipType } from "@/lib/data/departure-groups/departure-groups-bookings";

import {
  addTravellerRelationshipAction,
  removeTravellerRelationshipAction,
} from "@/app/(main)/departure-groups/actions";
import {
  PaymentStatusBadge,
  ProgressBar,
  SeatStatusBadge,
  VisaStatusBadge,
} from "@/app/(main)/departure-groups/components/status-badges";
import type {
  DepartureGroupBooking,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  TravellerRelationship,
} from "@/app/(main)/departure-groups/types";

const RELATIONSHIP_LABELS: Record<TravellerRelationshipType, string> = {
  MAHRAM: "mahram",
  SPOUSE: "spouse",
  PARENT: "parent",
  CHILD: "child",
  SIBLING: "sibling",
  COMPANION: "companion",
  OTHER: "related",
};

export default function BookingTravellersTab({
  booking,
  travellers,
  group,
  travellerRelationships,
  can,
  onChanged,
}: {
  booking: DepartureGroupBooking;
  travellers: DepartureGroupManifestRow[];
  group: DepartureGroupListItem;
  travellerRelationships: TravellerRelationship[];
  can: DepartureGroupCapabilities;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [relationshipOpen, setRelationshipOpen] = useState(false);
  const [relFrom, setRelFrom] = useState("");
  const [relTo, setRelTo] = useState("");
  const [relType, setRelType] = useState<TravellerRelationshipType>("MAHRAM");
  const [relIsMahram, setRelIsMahram] = useState(true);
  const [savingRelationship, setSavingRelationship] = useState(false);
  const [relationshipError, setRelationshipError] = useState<string | null>(
    null,
  );

  const openRelationshipDialog = () => {
    setRelFrom("");
    setRelTo("");
    setRelType("MAHRAM");
    setRelIsMahram(true);
    setRelationshipError(null);
    setRelationshipOpen(true);
  };

  const submitRelationship = async () => {
    if (!relFrom || !relTo) {
      setRelationshipError("Choose both travellers.");
      return;
    }
    setSavingRelationship(true);
    const result = await addTravellerRelationshipAction({
      bookingId: booking.id,
      departureGroupId: group.id,
      fromPilgrimId: relFrom,
      toPilgrimId: relTo,
      relationship: relType,
      isMahram: relIsMahram,
    });
    setSavingRelationship(false);
    if (!result.ok) {
      setRelationshipError(result.error);
      return;
    }
    toast.add({ title: "Relationship recorded" });
    onChanged();
    setRelationshipOpen(false);
  };

  const removeRelationship = async (relationshipId: string) => {
    const result = await removeTravellerRelationshipAction({
      relationshipId,
      bookingId: booking.id,
      departureGroupId: group.id,
    });
    if (!result.ok) {
      toast.add({ title: result.error ?? "Could not remove the relationship" });
      return;
    }
    onChanged();
  };

  return (
    <div className={UI_STACK.page}>
          <Card className="p-0 overflow-x-auto no-scrollbar">
            <Table>
              <TableHeader>
                <TableRow className={UI_TABLE.headerRow}>
                  {[
                    "Pilgrim",
                    "Passport",
                    "Seat",
                    "Visa",
                    "Payment",
                    "Docs",
                  ].map((label) => (
                    <TableHead
                      key={label}
                      className={UI_TABLE.headCompact}
                    >
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody className={UI_TABLE.body}>
                {travellers.map((traveller) => (
                  <TableRow
                    key={traveller.id}
                    className="hover:bg-muted/40 cursor-pointer"
                    onClick={() =>
                      router.push(
                        `/departure-groups/${group.id}/pilgrim/${traveller.pilgrimId}`,
                      )
                    }
                  >
                    <TableCell className={`${UI_TEXT.body} ${UI_TABLE.cellCompact}`}>
                      {traveller.fullName}
                    </TableCell>
                    <TableCell className={`${UI_TEXT.numberMuted} ${UI_TABLE.cellCompact}`}>
                      {traveller.passportNumber ?? "—"}
                    </TableCell>
                    <TableCell className={UI_TABLE.cellCompact}>
                      <SeatStatusBadge value={traveller.seatStatus} />
                    </TableCell>
                    <TableCell className={UI_TABLE.cellCompact}>
                      <VisaStatusBadge value={traveller.visaStatus} />
                    </TableCell>
                    <TableCell className={UI_TABLE.cellCompact}>
                      <PaymentStatusBadge value={traveller.paymentStatus} />
                    </TableCell>
                    <TableCell className={UI_TABLE.cellCompact}>
                      <div className={`${UI_STACK.xs} min-w-20`}>
                        <span className={`${UI_TEXT.caption} tabular-nums text-foreground`}>
                          {traveller.documentsCompleted} /{" "}
                          {traveller.documentsRequired}
                        </span>
                        <ProgressBar
                          percent={traveller.documentCompletionPercent}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card className={`${UI_STACK.md} p-4`}>
            <div className={UI_ROW.between}>
              <div>
                <p className={UI_TEXT.bodyStrong}>
                  Traveller relationships
                </p>
                <p className={UI_TEXT.meta}>
                  Mahram, spouse and family links between travellers on this
                  booking.
                </p>
              </div>
              {can.addBookings && travellers.length >= 2 && (
                <Button
                  size="sm"
                  variant="outline_without_border"
                  onClick={openRelationshipDialog}
                >
                  <Plus /> Add
                </Button>
              )}
            </div>
            {travellerRelationships.length === 0 ? (
              <p className={UI_TEXT.meta}>
                No relationships recorded yet.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-border/20">
                {travellerRelationships.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className={`${UI_ROW.default} ${UI_TEXT.body} min-w-0`}>
                      <UserRound className={`${UI_ICON.smMuted} shrink-0`} />
                      <span className="truncate">
                        {r.fromName} is {RELATIONSHIP_LABELS[r.relationship]} of{" "}
                        {r.toName}
                      </span>
                      {r.isMahram && (
                        <Badge variant="secondary" className="shrink-0">
                          Mahram
                        </Badge>
                      )}
                    </div>
                    {can.addBookings && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Remove relationship"
                        onClick={() => removeRelationship(r.id)}
                      >
                        <X className={UI_ICON.sm} />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

      {can.addBookings && (
        <Dialog open={relationshipOpen} onOpenChange={setRelationshipOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Traveller Relationship</DialogTitle>
              <DialogDescription>
                Both travellers must already be on this booking.
              </DialogDescription>
            </DialogHeader>
            <div className={UI_STACK.md}>
              <div className={UI_STACK.field}>
                <label className={UI_TEXT.labelMuted}>
                  Traveller
                </label>
                <Select
                  value={relFrom}
                  onValueChange={(v) => setRelFrom(v ?? "")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a traveller" />
                  </SelectTrigger>
                  <SelectContent>
                    {travellers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={UI_STACK.field}>
                <label className={UI_TEXT.labelMuted}>
                  Relationship
                </label>
                <Select
                  value={relType}
                  onValueChange={(v) =>
                    setRelType((v ?? "MAHRAM") as TravellerRelationshipType)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      Object.keys(
                        RELATIONSHIP_LABELS,
                      ) as TravellerRelationshipType[]
                    ).map((type) => (
                      <SelectItem key={type} value={type}>
                        {RELATIONSHIP_LABELS[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={UI_STACK.field}>
                <label className={UI_TEXT.labelMuted}>
                  of
                </label>
                <Select value={relTo} onValueChange={(v) => setRelTo(v ?? "")}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a traveller" />
                  </SelectTrigger>
                  <SelectContent>
                    {travellers
                      .filter((t) => t.id !== relFrom)
                      .map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.fullName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <label className={`${UI_ROW.default} ${UI_TEXT.body}`}>
                <Checkbox
                  checked={relIsMahram}
                  onCheckedChange={(v) => setRelIsMahram(Boolean(v))}
                />
                Satisfies a mahram requirement
              </label>
              {relationshipError && (
                <p className={UI_TEXT.error}>{relationshipError}</p>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline_without_border"
                onClick={() => setRelationshipOpen(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={savingRelationship}
                onClick={submitRelationship}
              >
                {savingRelationship ? "Saving…" : "Add relationship"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
