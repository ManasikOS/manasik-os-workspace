"use client";

/**
 * Ask Manasik about this Lead — a one-question-at-a-time command dialog,
 * scoped to one lead's data. No conversation history is kept.
 */

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Loader2 } from "lucide-react";
import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SUGGESTED_QUESTIONS } from "@/lib/copilot/sales/ask-manasik";
import type { AskFollowUp, CopilotAnswer, ReplyLanguage } from "@/lib/copilot/sales/types";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { askManasikAction } from "../../copilot-actions";
import { useLeads } from "../../leads-store";
import type { LeadListItem } from "../../types";
import { BulletList, SourceNote } from "./offer-parts";
import { UI_DIALOG, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface AskManasikDialogProps {
  lead: LeadListItem;
  onClose: () => void;
  onUseInReply: (answer: string) => void;
  onBuildOffer: () => void;
  onCreateQuote: (offerId: string) => void;
  onDraftReply: (language: ReplyLanguage) => void;
}

export default function AskManasikDialog({
  lead,
  onClose,
  onUseInReply,
  onBuildOffer,
  onCreateQuote,
  onDraftReply,
}: AskManasikDialogProps) {
  const say = useDataLabel();
  const { can } = useLeads();
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [answer, setAnswer] = useState<CopilotAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setPending(true);
    setError(null);
    const result = await askManasikAction({ leadId: lead.id, question: trimmed });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAnswer(result);
  };

  const allowed = (followUp: AskFollowUp): boolean => {
    if (followUp.action === "CREATE_QUOTE") return can.createQuoteDraft;
    if (followUp.action === "USE_IN_REPLY" || followUp.action === "DRAFT_REPLY") return can.draftCustomerReply;
    return true;
  };

  const run = (followUp: AskFollowUp) => {
    if (!answer) return;
    switch (followUp.action) {
      case "USE_IN_REPLY":
        onUseInReply(answer.answer);
        break;
      case "BUILD_OFFER":
        onBuildOffer();
        break;
      case "CREATE_QUOTE":
        onCreateQuote(followUp.offerId);
        break;
      case "DRAFT_REPLY":
        onDraftReply(followUp.language);
        break;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.scrollingXl}>
        <DialogHeader>
          <DialogTitle>{say("Ask Manasik about this Lead")}</DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}{" "}{say("· answers use only this lead’s data and live package/group records")}
          </DialogDescription>
        </DialogHeader>

        <div className={`${UI_STACK.card} ${UI_DIALOG.scrollBody}`}>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((suggestion) => (
              <Button key={suggestion} size="xs" variant="outline" onClick={() => ask(suggestion)} disabled={pending}>
                {suggestion}
              </Button>
            ))}
          </div>

          <form
            className={UI_ROW.default}
            onSubmit={(event) => {
              event.preventDefault();
              void ask(question);
            }}
          >
            <Input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={say("Ask a question...")}
              aria-label={say("Question")}
              maxLength={500}
            />
            <Button type="submit" disabled={pending || !question.trim()}>
              {pending && <Loader2 className="animate-spin" />}
              {say("Ask")}
            </Button>
          </form>

          {error && <p className={cn("text-sm", TONE_TEXT.danger)}>{error}</p>}

          {pending && (
            <p className={`${UI_ROW.default} ${UI_TEXT.bodyMuted}`}>
              <Loader2 className={`${UI_ICON.md} animate-spin`} />{" "}{say("Manasik Copilot is reading this lead…")}
            </p>
          )}

          {answer && !pending && (
            <div className={`${UI_STACK.md} ${UI_PANEL.summary}`}>
              <p className={UI_TEXT.meta}>{answer.question}</p>
              <p className={`${UI_TEXT.body} whitespace-pre-wrap`}>{answer.answer}</p>
              <BulletList title={say("Based on")} items={answer.sources} />
              <SourceNote source={answer.source} />
              {answer.followUps.filter(allowed).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {answer.followUps.filter(allowed).map((followUp) => (
                    <Button key={followUp.label} size="sm" variant="outline" onClick={() => run(followUp)}>
                      {followUp.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

      </DialogContent>
    </Dialog>
  );
}
