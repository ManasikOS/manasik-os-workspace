"use client";

import { MessageCircle } from "lucide-react";
import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToneBadge } from "@/components/ui/tone-badge";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { cn } from "@/lib/utils";

import { useDocuments } from "../documents-store";
import type { PilgrimDocumentsRow } from "../pilgrim-rows";
import type { DocumentListItem } from "../types";
import {
  AI_VERDICT_LABELS,
  AI_VERDICT_TONES,
  SHORT_STATUS_LABELS,
  daysRemainingLabel,
  documentTypeLabel,
  formatDate,
  statusToneFor,
} from "../utils";
import ReviewDocumentPanel from "./review-document-panel";

interface PilgrimDocumentsSheetProps {
  pilgrim: PilgrimDocumentsRow | null;
  onClose: () => void;
  onSendWhatsapp: (pilgrim: PilgrimDocumentsRow) => void;
}

/**
 * Everything one pilgrim has to hand in: the list on the left, the chosen
 * document on the right. A phone shows one of the two at a time.
 */
const PilgrimDocumentsSheet = ({ pilgrim, onClose, onSendWhatsapp }: PilgrimDocumentsSheetProps) => {
  const { can, aiConfigured } = useDocuments();
  // Ids, not the documents, so the panel shows the fresh copy after a save.
  const [pickedId, setPickedId] = useState<string | null>(null);
  // Fixed on open, so a save that re-orders the list does not swap the document being read.
  const [firstId, setFirstId] = useState<string | null>(null);

  useResetOnOpen(pilgrim !== null, pilgrim?.pilgrimId ?? "", () => {
    setPickedId(null);
    setFirstId(pilgrim?.documents[0]?.documentId ?? null);
  });

  const documents = pilgrim?.documents ?? [];
  const selected = documents.find((d) => d.documentId === (pickedId ?? firstId)) ?? documents[0] ?? null;

  const journeys = new Map<string, DocumentListItem[]>();
  for (const item of documents) {
    journeys.set(item.journeyId, [...(journeys.get(item.journeyId) ?? []), item]);
  }

  return (
    <Sheet open={pilgrim !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-5xl!">
        <SheetHeader className="px-5 pr-12">
          <SheetTitle>{pilgrim?.fullName}</SheetTitle>
          <SheetDescription>
            {pilgrim &&
              `${pilgrim.pilgrimReference} · ${pilgrim.requiredVerified} of ${pilgrim.requiredTotal} required documents verified`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1">
          <div
            className={cn(
              "flex min-h-0 w-full flex-col md:w-80 md:shrink-0 md:border-r md:border-border/40",
              pickedId && "max-md:hidden",
            )}
          >
            <div className="min-h-0 flex-1 overflow-y-auto custom-scroll">
              {[...journeys].map(([journeyId, items]) => (
                <section key={journeyId} aria-label={items[0].groupName}>
                  <h3 className="px-5 pt-4 pb-2 text-xs font-medium text-muted-foreground">
                    {items[0].groupName} · {daysRemainingLabel(items[0].daysToDeparture)}
                  </h3>
                  <ul className="divide-y divide-border/40">
                    {items.map((item) => {
                      const current = item.documentId === selected?.documentId;
                      return (
                        <li key={item.documentId}>
                          <button
                            type="button"
                            onClick={() => setPickedId(item.documentId)}
                            aria-current={current ? "true" : undefined}
                            className={cn(
                              "flex w-full cursor-pointer flex-col items-start gap-1.5 px-5 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                              // A phone has no panel beside the list, so nothing is marked there.
                              current && "md:bg-muted/70",
                            )}
                          >
                            <span className="text-sm font-medium text-foreground">{item.name}</span>
                            <span className="text-xs text-muted-foreground">
                              {documentTypeLabel(item.documentType)}
                              {!item.required && " · Optional"}
                              {item.dueAt && (
                                <span className={item.isOverdue ? "text-destructive" : undefined}>
                                  {" "}
                                  · Due {formatDate(item.dueAt)}
                                </span>
                              )}
                            </span>
                            <span className="flex flex-wrap gap-1">
                              <ToneBadge tone={statusToneFor(item)} label={SHORT_STATUS_LABELS[item.status] ?? item.status} />
                              {item.aiVerdict && (
                                <ToneBadge
                                  tone={AI_VERDICT_TONES[item.aiVerdict] ?? "neutral"}
                                  label={`AI ${(AI_VERDICT_LABELS[item.aiVerdict] ?? item.aiVerdict).toLowerCase()}`}
                                />
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
            {pilgrim && (
              <SheetFooter className="justify-start">
                <Button variant="outline_without_border" onClick={() => onSendWhatsapp(pilgrim)}>
                  <MessageCircle /> Send WhatsApp
                </Button>
              </SheetFooter>
            )}
          </div>

          <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", !pickedId && "max-md:hidden")}>
            {selected && (
              <ReviewDocumentPanel
                key={selected.documentId}
                item={selected}
                can={can}
                aiConfigured={aiConfigured}
                onBack={() => setPickedId(null)}
              />
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default PilgrimDocumentsSheet;
