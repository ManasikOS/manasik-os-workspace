"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import Link from "next/link";
import { DetailSection, Row, RowList } from "@/components/shared/detail-field";
import { EmptyState } from "@/components/ui/tone-badge";
import { useState } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { toast } from "@/components/ui/toast";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type { TravellerRelationshipType } from "@/lib/data/departure-groups/departure-groups-bookings";

import {
  addTravellerRelationshipAction,
  removeTravellerRelationshipAction,
} from "@/app/(main)/departure-groups/actions";
import {
  PaymentStatusBadge,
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
  const td = useTranslations("bookings");
  const say = useDataLabel();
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
      setRelationshipError(say("Choose both travellers."));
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
    toast.add({ title: say("Relationship recorded") });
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
      toast.add({ title: result.error ?? say("Could not remove the relationship") });
      return;
    }
    onChanged();
  };

  return (
    <div className={UI_STACK.page}>
      <DetailSection title={say("Travellers")}>
        <RowList>
          {travellers.map((traveller) => (
            <Row
              key={traveller.id}
              title={
                <Link
                  href={`/departure-groups/${group.id}/pilgrim/${traveller.pilgrimId}`}
                  className="hover:text-primary"
                >
                  {traveller.fullName}
                </Link>
              }
              meta={traveller.passportNumber ? td("passport", { number: traveller.passportNumber }) : td("passportMissing")}
              aside={
                <Button
                  size="sm"
                  variant="outline_without_border"
                  aria-label={td("openName", { name: traveller.fullName })}
                  render={
                    <Link href={`/departure-groups/${group.id}/pilgrim/${traveller.pilgrimId}`} />
                  }
                >
                  {say("Open")}
                </Button>
              }
            >
              <div className={`${UI_ROW.actions} mt-1`}>
                <span className={UI_ROW.icon}>
                  <span className={UI_TEXT.meta}>{say("Seat")}</span>
                  <span><SeatStatusBadge value={traveller.seatStatus} /></span>
                </span>
                <span className={UI_ROW.icon}>
                  <span className={UI_TEXT.meta}>{say("Visa")}</span>
                  <span><VisaStatusBadge value={traveller.visaStatus} /></span>
                </span>
                <span className={UI_ROW.icon}>
                  <span className={UI_TEXT.meta}>{say("Payment")}</span>
                  <span><PaymentStatusBadge value={traveller.paymentStatus} /></span>
                </span>
              </div>
            </Row>
          ))}
        </RowList>
      </DetailSection>

      <DetailSection
        title={say("Relationships")}
        act={
          can.addBookings &&
          travellers.length >= 2 && (
            <Button size="sm" variant="outline_without_border" onClick={openRelationshipDialog}>
              <Plus />{" "}{say("Add")}
            </Button>
          )
        }
      >
        {travellerRelationships.length === 0 ? (
          <EmptyState
            title={say("No relationships recorded")}
            description={say("Mahram, spouse and family links between travellers on this booking.")}
          />
        ) : (
          <RowList>
            {travellerRelationships.map((r) => (
              <Row
                key={r.id}
                title={td("relation", { from: r.fromName, relation: say(RELATIONSHIP_LABELS[r.relationship]), to: r.toName })}
                meta={r.isMahram ? say("Satisfies a mahram requirement") : undefined}
                aside={
                  can.addBookings && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={say("Remove relationship")}
                      onClick={() => removeRelationship(r.id)}
                    >
                      <X className={UI_ICON.sm} />
                    </Button>
                  )
                }
              />
            ))}
          </RowList>
        )}
      </DetailSection>

      {can.addBookings && (
        <Dialog open={relationshipOpen} onOpenChange={setRelationshipOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{say("Add Traveller Relationship")}</DialogTitle>
              <DialogDescription>
                {say("Both travellers must already be on this booking.")}
              </DialogDescription>
            </DialogHeader>
            <div className={UI_STACK.md}>
              <div className={UI_STACK.field}>
                <label className={UI_TEXT.labelMuted}>
                  {say("Traveller")}
                </label>
                <Select
                  value={relFrom}
                  onValueChange={(v) => setRelFrom(v ?? "")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={say("Choose a traveller")}>
                      {travellers.find((t) => t.id === relFrom)?.fullName}
                    </SelectValue>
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
                  {say("Relationship")}
                </label>
                <Select
                  value={relType}
                  onValueChange={(v) =>
                    setRelType((v ?? "MAHRAM") as TravellerRelationshipType)
                  }
                >
                  <SelectTrigger>
                    <SelectValue>{say(RELATIONSHIP_LABELS[relType])}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      Object.keys(
                        RELATIONSHIP_LABELS,
                      ) as TravellerRelationshipType[]
                    ).map((type) => (
                      <SelectItem key={type} value={type}>
                        {say(RELATIONSHIP_LABELS[type])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={UI_STACK.field}>
                <label className={UI_TEXT.labelMuted}>
                  {say("of")}
                </label>
                <Select value={relTo} onValueChange={(v) => setRelTo(v ?? "")}>
                  <SelectTrigger>
                    <SelectValue placeholder={say("Choose a traveller")}>
                      {travellers.find((t) => t.id === relTo)?.fullName}
                    </SelectValue>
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
                {say("Satisfies a mahram requirement")}
              </label>
              {relationshipError && (
                <p className={UI_TEXT.error}>{say(relationshipError)}</p>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline_without_border"
                onClick={() => setRelationshipOpen(false)}
              >
                {say("Cancel")}
              </Button>
              <Button
                disabled={savingRelationship}
                onClick={submitRelationship}
              >
                {savingRelationship ? say("Saving…") : say("Add relationship")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
