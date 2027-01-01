"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { PhoneInput } from "@/components/ui/phone-input";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  ROLE_LABELS,
  type StaffRole,
} from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Ban,
  Loader2,
  MoreHorizontal,
  XCircle,
} from "lucide-react";
import React, { useState, useTransition } from "react";

import {
  DocumentStatusBadge,
  ProgressBar,
  VisaStatusBadge,
} from "../../components/status-badges";
import {
  rejectDocumentAction,
  submitDocumentAction,
  updatePilgrimRecordAction,
  verifyDocumentAction,
  waiveDocumentAction,
} from "../../actions";
import {
  createDocumentDownloadUrl,
  createDocumentUploadUrl,
} from "../../document-storage";
import type { DepartureGroupManifestRow, PilgrimDocument } from "../../types";
import { DOCUMENT_STAGE_LABELS, formatDate } from "../../utils";
import SectionHeading from "@/components/shared/section-heading";
import { DatePicker } from "@/components/shared/date-time-picker";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { UI_DIALOG, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface PilgrimDocumentsDrawerProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  role: StaffRole;
  open: boolean;
  onClose: () => void;
}

/**
 * One traveller's actual document checklist.
 *
 * This is the screen the module was missing. The Documents & Visa tab used to
 * show "4 / 8" and two icon buttons — one that marked all eight verified at
 * once and one that decremented the count by one — so the two questions an
 * operator actually has ("which one is missing?" and "why did this come
 * back?") had no answer anywhere in the product. Every document here carries
 * its own status, the stage it blocks, the role that signs it off, the file it
 * was proved with and, when refused, the reason.
 */
const PilgrimDocumentsDrawer = ({
  row: rowProp,
  departureGroupId,
  role,
  open,
  onClose,
}: PilgrimDocumentsDrawerProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PilgrimDocument | null>(null);
  const [reason, setReason] = useState("");
  const [waiving, setWaiving] = useState(false);

  // The caller clears the row in the same render that closes the dialog, so hold
  // on to the last one until it has animated out.
  const [heldRow, setHeldRow] = useState(rowProp);
  if (open && heldRow !== rowProp) setHeldRow(rowProp);
  const row = open ? rowProp : heldRow;

  const [passportNumber, setPassportNumber] = useState(
    row?.passportNumber ?? "",
  );
  const [passportExpiry, setPassportExpiry] = useState(
    row?.passportExpiry ?? "",
  );
  const [contactName, setContactName] = useState(
    row?.emergencyContactName ?? "",
  );
  const [contactPhone, setContactPhone] = useState(
    row?.emergencyContactPhone ?? "",
  );

  // Keyed on the traveller, not on the `row` object: every action in here
  // refreshes the group, which hands down a fresh `row` with the same id, and
  // re-syncing on that would throw away a next-of-kin the operator had typed
  // but not yet saved.
  useResetOnOpen(open, row?.id ?? "", () => {
    setBusyId(null);
    setRejecting(null);
    setReason("");
    setWaiving(false);
    setPassportNumber(row?.passportNumber ?? "");
    setPassportExpiry(row?.passportExpiry ?? "");
    setContactName(row?.emergencyContactName ?? "");
    setContactPhone(row?.emergencyContactPhone ?? "");
  });

  const run = (
    id: string,
    work: () => Promise<{ ok: true } | { ok: false; error: string }>,
    successTitle: string,
  ) => {
    setBusyId(id);
    startTransition(async () => {
      try {
        const result = await work();
        if (!result.ok) {
          toast.add({ title: say("Could not update"), description: result.error });
          return;
        }
        toast.add({ title: successTitle, description: row?.fullName });
      } catch {
        // A dropped connection must not leave the row spinning with no way back.
        toast.add({
          title: say("Could not update"),
          description: say("The change did not reach the server. Try again."),
        });
      } finally {
        setBusyId(null);
      }
    });
  };

  /**
   * Uploads straight to the private bucket with a one-shot signed URL, then
   * records the resulting object path. The file never passes through a Server
   * Action body, so a 10 MB passport scan is not serialised through the app.
   */
  const upload = (document: PilgrimDocument, file: File) => {
    if (!row) return;
    setBusyId(document.id);
    startTransition(async () => {
      try {
        const signed = await createDocumentUploadUrl({
          departureGroupId,
          pilgrimId: row.id,
          documentId: document.id,
          contentType: file.type,
          sizeBytes: file.size,
        });
        if (!signed.ok) {
          toast.add({ title: say("Upload refused"), description: signed.error });
          return;
        }

        const endpoint = `/storage/v1/object/upload/sign/pilgrim-documents/${signed.path}?token=${encodeURIComponent(signed.token)}`;
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_SUPABASE_URL}${endpoint}`,
          {
            method: "PUT",
            headers: { "Content-Type": file.type },
            body: file,
          },
        );

        if (!response.ok) {
          toast.add({
            title: say("Upload failed"),
            description: say("The file could not be stored. Try again."),
          });
          return;
        }

        const recorded = await submitDocumentAction({
          documentId: document.id,
          departureGroupId,
          filePath: signed.path,
          fileName: signed.fileName,
          fileSizeBytes: file.size,
        });

        if (!recorded.ok) {
          toast.add({ title: say("Could not record"), description: recorded.error });
          return;
        }
        toast.add({
          title: say("Document received"),
          description: td("awaitingVerification", { name: document.name, role: say(ROLE_LABELS[document.verifiedByRole as StaffRole] ?? document.verifiedByRole) }),
        });
      } catch {
        // The PUT to storage is a plain fetch: a dropped connection rejects here
        // rather than returning, and would otherwise leave the row spinning.
        toast.add({
          title: say("Upload failed"),
          description: say("The file could not be stored. Try again."),
        });
      } finally {
        setBusyId(null);
      }
    });
  };

  const openFile = (document: PilgrimDocument) => {
    const path = document.filePath;
    if (!path) return;
    // The tab is claimed synchronously, inside the click, because the signed
    // link takes a server round trip to mint and a `window.open` after an await
    // is no longer attributed to the gesture — every popup blocker swallows it.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    startTransition(async () => {
      try {
        const link = await createDocumentDownloadUrl(path);
        if (!link.ok) {
          tab?.close();
          toast.add({ title: say("Could not open"), description: link.error });
          return;
        }
        if (tab) tab.location.replace(link.url);
        else window.open(link.url, "_blank", "noopener,noreferrer");
      } catch {
        tab?.close();
        toast.add({
          title: say("Could not open"),
          description: say("That document could not be reached. Try again."),
        });
      }
    });
  };

  const confirmRejection = () => {
    if (!rejecting) return;
    const document = rejecting;
    const text = reason.trim();
    run(
      document.id,
      async () => {
        const result = waiving
          ? await waiveDocumentAction({
              documentId: document.id,
              departureGroupId,
              reason: text,
            })
          : await rejectDocumentAction({
              documentId: document.id,
              departureGroupId,
              reason: text,
            });
        if (result.ok) {
          setRejecting(null);
          setReason("");
          setWaiving(false);
        }
        return result;
      },
      waiving ? "Requirement waived" : "Document rejected",
    );
  };

  // Only edited fields are sent, so an older value that no longer passes
  // validation cannot block a fix to a different one.
  const changed = (value: string, saved: string | null | undefined) =>
    value.trim() === (saved ?? "") ? undefined : value.trim() || null;
  const edits = {
    passportNumber: changed(passportNumber, row?.passportNumber),
    passportExpiry: changed(passportExpiry, row?.passportExpiry),
    emergencyContactName: changed(contactName, row?.emergencyContactName),
    emergencyContactPhone: changed(contactPhone, row?.emergencyContactPhone),
  };
  const dirty = Object.values(edits).some((value) => value !== undefined);

  const saveRecord = () => {
    if (!row || !dirty) return;
    run(
      "record",
      () =>
        updatePilgrimRecordAction({ id: row.id, departureGroupId, ...edits }),
      "Traveller record updated",
    );
  };

  const showRecord =
    can.viewSensitiveTravellerData && can.manageDocumentsAndVisa;

  // Grouped by the gate they block, because that is the order the work
  // actually happens in — and the reason a visa stage arrives or does not.
  const stages = [
    "ON_BOOKING",
    "BEFORE_VISA_SUBMISSION",
    "BEFORE_FINAL_PAYMENT",
    "BEFORE_DEPARTURE",
  ] as const;

  // One line at the top; each refusal's full reason sits on its own row.
  const rejected = row?.documents.filter((d) => d.status === "REJECTED") ?? [];
  const passportIssue = row?.passportValidityIssue ?? null;
  const summary = [
    rejected.length > 0 &&
      td("itemsRejected", { count: rejected.length }),
    passportIssue &&
      (!rejected.some((d) => d.rejectionReason === passportIssue)
        ? passportIssue
        : !row?.passportNumber
          ? "No passport number on file"
          : !row.passportExpiry
            ? "No passport expiry on file"
            : "Passport validity problem"),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Dialog
        open={open}
        busy={isPending}
        onOpenChange={(next) => !next && onClose()}
      >
        <DialogContent className="sm:max-w-[min(64rem,calc(100%-2rem))]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              {row?.fullName}
              {row && <VisaStatusBadge value={row.visaStatus} />}
            </DialogTitle>
            <DialogDescription>
              {row?.bookingReference} · {row?.documentsCompleted}{" "}{say("of")}{" "}
              {row?.documentsRequired}{" "}{say("requirements verified")}
            </DialogDescription>
          </DialogHeader>

          {row && (
            // Stacked, the whole body scrolls; side by side, each column scrolls on its own.
            <div
              className={cn(
                "flex max-h-[70vh] flex-col gap-6 overflow-y-auto custom-scroll pr-1",
                showRecord &&
                  "lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden",
              )}
            >
              {/* The traveller facts three of the requirements are checked
                against. Filling these in clears those requirements rather than
                asking anyone to assert them. */}
              {showRecord && (
                <form
                  className={`${UI_STACK.md} shrink-0 border-b border-border/60 pb-4 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:pr-6 lg:pb-0 custom-scroll`}
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveRecord();
                  }}
                >
                  <SectionHeading title={say("Traveller record")} />
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    <InputGroup>
                      <InputGroupAddon align={"block-start"}>
                        <InputGroupText>{say("Passport number")}</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={say("Passport number")}
                        value={passportNumber}
                        onChange={(e) => setPassportNumber(e.target.value)}
                        maxLength={20}
                        autoComplete="off"
                        className="tabular-nums"
                        placeholder="N1234567"
                      />
                    </InputGroup>

                    <DatePicker
                      label={say("Passport expiry")}
                      value={passportExpiry}
                      onChange={setPassportExpiry}
                    />

                    <InputGroup>
                      <InputGroupAddon align={"block-start"}>
                        <InputGroupText>{say("Contact Name")}</InputGroupText>
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={say("Contact Name")}
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Mohamed"
                      />
                    </InputGroup>

                    <InputGroup>
                      <InputGroupAddon align={"block-start"}>
                        <InputGroupText>{say("Contact Phone")}</InputGroupText>
                      </InputGroupAddon>
                      <PhoneInput
                        aria-label={say("Contact Phone")}
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+94 …"
                      />
                    </InputGroup>
                  </div>
                  <div className="justify-end w-full flex">
                    <Button
                      type="submit"
                      className="lg:w-full"
                      disabled={!dirty || (isPending && busyId === "record")}
                    >
                      {isPending && busyId === "record" && (
                        <Loader2 className="animate-spin" />
                      )}
                      {say("Save traveller record")}
                    </Button>
                  </div>
                </form>
              )}

              <div
                className={`${UI_STACK.card} min-w-0 lg:min-h-0 lg:overflow-y-auto lg:pr-1 custom-scroll`}
              >
                {summary && (
                  <p className={`${UI_TEXT.error} flex items-center gap-2`}>
                    <AlertTriangle className="size-4 shrink-0" />
                    {summary}
                  </p>
                )}

                {row.documents.length === 0 ? (
                  <p className={UI_TEXT.meta}>
                    {say("No document checklist was copied for this traveller's group.")}
                  </p>
                ) : (
                  stages.map((stage) => {
                    const documents = row.documents.filter(
                      (d) => d.requiredByStage === stage,
                    );
                    if (documents.length === 0) return null;

                    return (
                      <div key={stage} className={UI_STACK.sm}>
                        <SectionHeading title={say(DOCUMENT_STAGE_LABELS[stage])} />
                        <ul
                          className={`divide-y  border-y border-border/60 ${UI_ROW.divider}`}
                        >
                          {documents.map((document) => (
                            <DocumentRow
                              key={document.id}
                              document={document}
                              role={role}
                              busy={isPending && busyId === document.id}
                              onUpload={(file) => upload(document, file)}
                              onOpen={() => openFile(document)}
                              onVerify={() =>
                                run(
                                  document.id,
                                  () =>
                                    verifyDocumentAction({
                                      documentId: document.id,
                                      departureGroupId,
                                    }),
                                  "Document verified",
                                )
                              }
                              onReject={() => {
                                setWaiving(false);
                                setReason("");
                                setRejecting(document);
                              }}
                              onWaive={() => {
                                setWaiving(true);
                                setReason("");
                                setRejecting(document);
                              }}
                            />
                          ))}
                        </ul>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={rejecting !== null}
        onOpenChange={(next) => {
          if (!next) {
            setRejecting(null);
            setReason("");
            setWaiving(false);
          }
        }}
      >
        <DialogContent className={UI_DIALOG.md}>
          <DialogHeader>
            <DialogTitle>
              {waiving ? say("Waive requirement") : say("Reject document")}
            </DialogTitle>
            <DialogDescription>
              {rejecting?.name}
              {waiving
                ? say("— say why it does not apply to this traveller.")
                : say("— the traveller sees this reason, so name the actual problem.")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder={
              waiving
                ? say("Infant — no NIC issued.")
                : say("Scan is cropped; the full bio-page must be visible.")
            }
          />
          <div className={UI_ROW.footer}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRejecting(null);
                setReason("");
                setWaiving(false);
              }}
            >
              {say("Cancel")}
            </Button>
            <Button
              size="sm"
              variant={waiving ? "secondary" : "destructive"}
              onClick={confirmRejection}
              disabled={reason.trim().length < 3 || isPending}
            >
              {isPending && <Loader2 className="animate-spin" />}
              {waiving ? say("Waive") : say("Reject")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

function DocumentRow({
  document,
  role,
  busy,
  onUpload,
  onOpen,
  onVerify,
  onReject,
  onWaive,
}: {
  document: PilgrimDocument;
  role: StaffRole;
  busy: boolean;
  onUpload: (file: File) => void;
  onOpen: () => void;
  onVerify: () => void;
  onReject: () => void;
  onWaive: () => void;
}) {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  // The template names the role that signs each requirement off; Admin may
  // always act, because somebody has to be able to unblock a group.
  const mayVerify =
    can.manageDocumentsAndVisa &&
    (role === "ADMIN" || role === document.verifiedByRole);

  const mayUpload =
    can.manageDocumentsAndVisa &&
    can.viewSensitiveTravellerData &&
    !document.systemChecked &&
    document.status !== "NOT_APPLICABLE";
  const mayReject =
    mayVerify &&
    document.status !== "NOT_SUBMITTED" &&
    document.status !== "NOT_APPLICABLE";
  const mayWaive = mayVerify && document.status !== "NOT_APPLICABLE";

  return (
    <li
      className={cn(
        "flex flex-col gap-2 border-l-2 border-l-transparent py-2.5 pl-3 sm:flex-row sm:items-center sm:gap-3",
        document.status === "REJECTED" && "border-l-destructive/60",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className={`${UI_TEXT.body} truncate`}>{document.name}</p>
        <p className={UI_TEXT.caption}>
          {document.category} ·{" "}
          {document.systemChecked
            ? say("checked automatically")
            : td("verifiedBy", { role: say(ROLE_LABELS[document.verifiedByRole as StaffRole] ?? document.verifiedByRole) })}
          {document.verifiedAt && document.status === "VERIFIED"
            ? td("verifiedOn", { name: document.verifiedByName ?? say("Staff"), date: formatDate(document.verifiedAt, locale) })
            : ""}
        </p>
        {document.status === "REJECTED" && document.rejectionReason && (
          <p className={`${UI_TEXT.errorCaption} mt-0.5 tabular-nums`}>
            {document.rejectionReason}
          </p>
        )}
        {document.status === "NOT_APPLICABLE" && document.notes && (
          <p className={`${UI_TEXT.caption} mt-0.5`}>{document.notes}</p>
        )}
      </div>

      <DocumentStatusBadge value={document.status} />

      <div className={`${UI_ROW.tight} shrink-0 sm:min-w-44 sm:justify-end`}>
        {document.filePath && can.viewSensitiveTravellerData && (
          <Button variant="ghost" size="xs" onClick={onOpen}>
            {say("View")}
          </Button>
        )}

        {mayUpload && (
          <label
            className={cn(
              buttonVariants({ variant: "ghost", size: "xs" }),
              "cursor-pointer focus-within:ring-2 focus-within:ring-primary",
              busy && "pointer-events-none opacity-50",
            )}
          >
            {busy && <Loader2 className="animate-spin" />}
            {say("Upload")}
            <input
              type="file"
              className="sr-only"
              aria-label={td("uploadName", { name: document.name })}
              accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Reset so re-picking the same file fires change again.
                e.target.value = "";
                if (file) onUpload(file);
              }}
            />
          </label>
        )}

        {mayVerify &&
          !document.systemChecked &&
          document.status !== "VERIFIED" && (
            <Button
              variant="ghost"
              size="xs"
              disabled={busy}
              onClick={onVerify}
            >
              {say("Verify")}
            </Button>
          )}

        {(mayReject || mayWaive) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={busy}
                  aria-label={td("moreFor", { name: document.name })}
                >
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="min-w-48">
              {mayReject && (
                <DropdownMenuItem onClick={onReject}>
                  <XCircle />{" "}{say("Reject")}
                </DropdownMenuItem>
              )}
              {mayWaive && (
                <DropdownMenuItem onClick={onWaive}>
                  <Ban />{" "}{say("Waive (not applicable)")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}

export default PilgrimDocumentsDrawer;
