"use client";

import { PermissionDenied } from "@/app/(main)/departure-groups/components/status-badges";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DetailSection,
  Field,
  FieldGrid,
} from "@/components/shared/detail-field";
import { UI_DIALOG, UI_ROW, UI_STACK } from "@/design-tokens";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EmptyState,
  ToneBadge,
} from "@/components/ui/tone-badge";
import { toast } from "@/components/ui/toast";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import Link from "next/link";
import React, { useState } from "react";

import type { PilgrimCapabilities } from "@/lib/access/pilgrims-access";
import type { PilgrimProfile } from "../../../types";
import {
  markVisaReadyOrSubmittedAction,
  markVisaUnderReviewAction,
  rejectPilgrimVisaAction,
} from "../../../actions";
import { VISA_STATUS_LABELS, VISA_STATUS_TONES } from "../../../utils";

export default function VisaTab({
  profile,
  can,
}: {
  profile: PilgrimProfile;
  can: PilgrimCapabilities;
}) {
  const say = useDataLabel();
  const router = useRouter();
  const journey = profile.activeJourneyRaw;
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (!can.viewPassportAndIdentity && !can.manageVisa)
    return <PermissionDenied what="Visa" />;
  if (!journey)
    return (
      <EmptyState
        title={say("No active journey")}
        description={say("A visa applies once this pilgrim is enrolled on a group.")}
      />
    );

  const refresh = () => router.refresh();
  const base = {
    pilgrimId: profile.person.id,
    departureGroupId: journey.departure_group_id,
    journeyId: journey.journey_id,
  };

  const submit = async () => {
    setBusy(true);
    const result = await markVisaReadyOrSubmittedAction(base);
    setBusy(false);
    if (!result.ok)
      return toast.add({
        title: say("Could not update"),
        description: result.error,
      });
    toast.add({ title: say("Visa marked submitted") });
    refresh();
  };

  const underReview = async () => {
    setBusy(true);
    const result = await markVisaUnderReviewAction(base);
    setBusy(false);
    if (!result.ok)
      return toast.add({
        title: say("Could not update"),
        description: result.error,
      });
    toast.add({ title: say("Moved to review") });
    refresh();
  };

  const reject = async () => {
    setBusy(true);
    const result = await rejectPilgrimVisaAction({
      ...base,
      reason,
      canReapply: true,
    });
    setBusy(false);
    if (!result.ok)
      return toast.add({
        title: say("Could not reject visa"),
        description: result.error,
      });
    toast.add({ title: say("Visa rejected") });
    setRejectOpen(false);
    setReason("");
    refresh();
  };

  return (
    <div className={UI_STACK.page}>
      <DetailSection
        title={say("Visa Status")}
        act={
          <ToneBadge
            tone={VISA_STATUS_TONES[journey.visa_status] ?? "neutral"}
            label={
              say(VISA_STATUS_LABELS[journey.visa_status] ?? journey.visa_status)
            }
          />
        }
      >
        <FieldGrid>
          <Field label={say("Visa type")} value={journey.journey_type} />
          <Field
            label={say("Visa number")}
            value={journey.visa_status === "APPROVED" ? "On file" : "—"}
          />
          <Field
            label={say("Submitted")}
            value={journey.visa_submitted_at ?? "Not yet"}
          />
          <Field label={say("Expiry")} value={journey.passport_expiry ?? "—"} />
        </FieldGrid>

        {can.manageVisa && (
          <div className={UI_ROW.actions}>
            {(journey.visa_status === "NOT_STARTED" ||
              journey.visa_status === "DOCUMENTS_PENDING" ||
              journey.visa_status === "READY_TO_SUBMIT") && (
              <Button size="sm" disabled={busy} onClick={submit}>
                {say("Record Submission")}
              </Button>
            )}
            {journey.visa_status === "SUBMITTED" && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={underReview}
              >
                {say("Mark Under Review")}
              </Button>
            )}
            {(journey.visa_status === "SUBMITTED" ||
              journey.visa_status === "UNDER_REVIEW") && (
              <>
                <Button
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/departure-groups/${journey.departure_group_id}?tab=documents`} />}
                >
                  {say("Upload & review visa")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setRejectOpen(true)}
                >
                  {say("Request Rework")}
                </Button>
              </>
            )}
          </div>
        )}
      </DetailSection>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className={`${UI_DIALOG.md} gap-4`}>
          <DialogHeader>
            <DialogTitle>{say("Request visa rework")}</DialogTitle>
          </DialogHeader>
          <Textarea
            aria-label={say("Reason for rework")}
            className="min-h-24"
            placeholder={say("Why was the visa rejected?")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              {say("Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={reject}
              disabled={!reason.trim() || busy}
            >
              {say("Confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
