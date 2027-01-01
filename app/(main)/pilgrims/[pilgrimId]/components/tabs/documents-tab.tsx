"use client";

import { PermissionDenied } from "@/app/(main)/departure-groups/components/status-badges";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Row, RowList } from "@/components/shared/detail-field";
import { UI_DIALOG, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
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
import React, { useMemo, useState } from "react";

import type { PilgrimCapabilities } from "@/lib/access/pilgrims-access";
import type { DepartureGroupPilgrimDocumentRow } from "@/lib/types/departure-groups";
import type { Tone } from "@/lib/ui/tone";
import type { PilgrimProfile } from "../../../types";
import {
  rejectPilgrimDocumentAction,
  requestDocumentAction,
  submitDocumentOnBehalfAction,
  verifyPilgrimDocumentAction,
  waivePilgrimDocumentAction,
} from "../../../actions";
import { whatsappLink } from "../../../utils";
import { sendViaWhatsApp } from "@/lib/inbox/quick-chat/send-via-whatsapp";

const STATUS_LABELS: Record<string, string> = {
  NOT_SUBMITTED: "Missing",
  SUBMITTED: "Submitted",
  VERIFIED: "Verified",
  REJECTED: "Rejected / Rework Required",
  NOT_APPLICABLE: "Not Required",
};
const STATUS_TONES: Record<string, Tone> = {
  NOT_SUBMITTED: "danger",
  SUBMITTED: "info",
  VERIFIED: "success",
  REJECTED: "danger",
  NOT_APPLICABLE: "neutral",
};
const FILTERS = [
  "All",
  "Missing",
  "Submitted",
  "Verified",
  "Rejected / Rework Required",
] as const;

export default function DocumentsTab({
  profile,
  documents,
  can,
}: {
  profile: PilgrimProfile;
  documents: DepartureGroupPilgrimDocumentRow[];
  can: PilgrimCapabilities;
}) {
  const td = useTranslations("pilgrims");
  const say = useDataLabel();
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [rejectTarget, setRejectTarget] =
    useState<DepartureGroupPilgrimDocumentRow | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const journey = profile.activeJourneyRaw;

  const filtered = useMemo(() => {
    if (filter === "All") return documents;
    if (filter === "Missing")
      return documents.filter((d) => d.status === "NOT_SUBMITTED");
    if (filter === "Submitted")
      return documents.filter((d) => d.status === "SUBMITTED");
    if (filter === "Verified")
      return documents.filter((d) => d.status === "VERIFIED");
    return documents.filter((d) => d.status === "REJECTED");
  }, [documents, filter]);

  if (!can.viewDocuments) return <PermissionDenied what="Documents" />;
  if (!journey)
    return (
      <EmptyState
        title={say("No active journey")}
        description={say("Documents apply once this pilgrim is enrolled on a group.")}
      />
    );

  const refresh = () => router.refresh();

  const requestViaWhatsapp = async (doc: DepartureGroupPilgrimDocumentRow) => {
    const logRequest = () =>
      requestDocumentAction({
        pilgrimId: profile.person.id,
        departureGroupId: journey.departure_group_id,
        documentName: doc.name,
      });
    // With the popup the request is logged once the message has gone out; with the link, as before, straight away.
    const route = sendViaWhatsApp({
      channel: "WHATSAPP",
      to: profile.person.whatsapp_number,
      contactName: profile.person.full_name,
      draft: `Assalamu Alaikum ${profile.person.full_name}. Please upload your ${doc.name}.`,
      onSent: async () => {
        await logRequest();
      },
      fallbackUrl: whatsappLink(profile.person.whatsapp_number),
    });
    if (route === "LINK") await logRequest();
    toast.add({ title: say("Request logged") });
    refresh();
  };

  const markReceived = async (doc: DepartureGroupPilgrimDocumentRow) => {
    setBusyId(doc.id);
    const result = await submitDocumentOnBehalfAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      documentId: doc.id,
      documentName: doc.name,
    });
    setBusyId(null);
    if (!result.ok)
      return toast.add({
        title: say("Could not update"),
        description: result.error,
      });
    toast.add({ title: say("Marked received") });
    refresh();
  };

  const verify = async (doc: DepartureGroupPilgrimDocumentRow) => {
    setBusyId(doc.id);
    const result = await verifyPilgrimDocumentAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      documentId: doc.id,
      documentName: doc.name,
    });
    setBusyId(null);
    if (!result.ok)
      return toast.add({
        title: say("Could not verify"),
        description: result.error,
      });
    toast.add({ title: say("Document verified") });
    refresh();
  };

  const waive = async (doc: DepartureGroupPilgrimDocumentRow) => {
    setBusyId(doc.id);
    const result = await waivePilgrimDocumentAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      documentId: doc.id,
      documentName: doc.name,
      reason: "Not applicable to this traveller.",
    });
    setBusyId(null);
    if (!result.ok)
      return toast.add({
        title: say("Could not update"),
        description: result.error,
      });
    toast.add({ title: say("Marked not required") });
    refresh();
  };

  const confirmReject = async () => {
    if (!rejectTarget || !reason.trim()) return;
    setBusyId(rejectTarget.id);
    const result = await rejectPilgrimDocumentAction({
      pilgrimId: profile.person.id,
      departureGroupId: journey.departure_group_id,
      documentId: rejectTarget.id,
      documentName: rejectTarget.name,
      reason: reason.trim(),
    });
    setBusyId(null);
    setRejectTarget(null);
    setReason("");
    if (!result.ok)
      return toast.add({
        title: say("Could not reject"),
        description: result.error,
      });
    toast.add({ title: say("Document sent back") });
    refresh();
  };

  return (
    <div className={UI_STACK.page}>
      <div className={UI_ROW.actions} role="group" aria-label={say("Filter documents")}>
        {FILTERS.map((f) => (
          <Button
            key={f}
            variant={filter === f ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {say(f)}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={say("No documents in this view")} />
      ) : (
        <Card>
          <RowList>
            {filtered.map((doc) => (
              <Row
                key={doc.id}
                title={say(doc.name)}
                meta={`${say(doc.required ? "Required" : "Optional")} · ${say(doc.category)}`}
                aside={
                  <ToneBadge
                    tone={STATUS_TONES[doc.status] ?? "neutral"}
                    label={say(STATUS_LABELS[doc.status] ?? doc.status)}
                  />
                }
              >
                {doc.status === "REJECTED" && doc.rejection_reason && (
                  <p className={UI_TEXT.error}>{say("Reason:")}{" "}{doc.rejection_reason}</p>
                )}
                {doc.status === "VERIFIED" && doc.verified_by_name && (
                  <p className={UI_TEXT.meta}>
                    {say("Verified by")}{" "}{doc.verified_by_name}
                  </p>
                )}
                <div className={`${UI_ROW.actions} mt-1 empty:hidden`}>
                {doc.status === "NOT_SUBMITTED" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => requestViaWhatsapp(doc)}
                    >
                      {say("Request via WhatsApp")}
                    </Button>
                    {can.uploadDocuments && (
                      <Button
                        size="sm"
                        variant="outline_without_border"
                        disabled={busyId === doc.id}
                        onClick={() => markReceived(doc)}
                      >
                        {say("Mark Received")}
                      </Button>
                    )}
                    {can.verifyDocuments && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === doc.id}
                        onClick={() => waive(doc)}
                      >
                        {say("Mark Not Required")}
                      </Button>
                    )}
                  </>
                )}
                {doc.status === "SUBMITTED" && can.verifyDocuments && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => verify(doc)}
                      disabled={busyId === doc.id}
                    >
                      {say("Verify")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => setRejectTarget(doc)}
                    >
                      {say("Send Back")}
                    </Button>
                  </>
                )}
                {doc.status === "REJECTED" && can.uploadDocuments && (
                  <Button
                    size="sm"
                    variant="outline_without_border"
                    disabled={busyId === doc.id}
                    onClick={() => markReceived(doc)}
                  >
                    {say("Mark Re-submitted")}
                  </Button>
                )}
                </div>
              </Row>
            ))}
          </RowList>
        </Card>
      )}

      <Dialog
        open={!!rejectTarget}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent className={`${UI_DIALOG.md} gap-4`}>
          <DialogHeader>
            <DialogTitle>
              {td("sendBack", { name: rejectTarget?.name ?? "" })}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            aria-label={say("Reason for sending back")}
            className="min-h-24"
            placeholder={say("Why is this document being sent back?")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline_without_border"
              onClick={() => setRejectTarget(null)}
            >
              {say("Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={confirmReject}
              disabled={!reason.trim()}
            >
              {say("Send Back")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
