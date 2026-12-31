"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { reviewInboxApprovedAnswerAction } from "./approved-answer-actions";
import SectionHeading from "@/components/shared/section-heading";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsGroup } from "../../settings/components/settings-group";

export interface ApprovedAnswerCandidate { id: string; normalized_question: string; answer_text: string; occurrence_count: number }

export function ApprovedInboxAnswers({ candidates, canApprove }: { candidates: ApprovedAnswerCandidate[]; canApprove: boolean }) {
  const [pending, startTransition] = useTransition();
  const review = (answerId: string, decision: "APPROVE" | "REJECT") => startTransition(async () => {
    const result = await reviewInboxApprovedAnswerAction({ answerId, decision, ...(decision === "REJECT" ? { reason: "Rejected by an authorised reviewer." } : {}) });
    toast.add({ title: result.ok ? (decision === "APPROVE" ? "Answer approved" : "Answer retired") : "Could not review answer", ...(!result.ok ? { description: result.error } : {}) });
  });
  if (candidates.length === 0) return null;
  return (
    <section className={UI_STACK.card}>
      <SectionHeading
        title="Repeated answer candidates"
        description="Only approved, grounded answers can be reused. Prices, availability and sensitive advice are never eligible."
      />
      {candidates.map((candidate) => (
        <SettingsGroup key={candidate.id} title={candidate.normalized_question} description={`Seen consistently ${candidate.occurrence_count} times`}>
          <p className={UI_TEXT.bodyMuted}>{candidate.answer_text}</p>
          {canApprove && (
            <div className={UI_ROW.footer}>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => review(candidate.id, "REJECT")}>
                Reject
              </Button>
              <Button size="sm" disabled={pending} onClick={() => review(candidate.id, "APPROVE")}>
                Approve
              </Button>
            </div>
          )}
        </SettingsGroup>
      ))}
    </section>
  );
}
