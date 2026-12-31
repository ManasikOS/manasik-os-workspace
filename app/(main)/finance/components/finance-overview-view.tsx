"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import SectionHeading from "@/components/shared/section-heading";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { generateCashRiskBriefingAction, type CashRiskBriefingActionResult } from "../actions";

/** Staff-triggered assistance below the deterministic Finance queue. */
export default function FinanceCashRiskBriefing() {
  const [briefing, setBriefing] = useState<CashRiskBriefingActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const runBriefing = () => {
    startTransition(async () => {
      const result = await generateCashRiskBriefingAction();
      setBriefing(result);
    });
  };

  return (
    <Card className="gap-3">
      <SectionHeading
        title="Cash risk summary"
        description="A short written summary of what is owed to you, what you owe, and where the risk is."
        act={
          <Button variant="outline" size="sm" onClick={runBriefing} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : briefing && <RefreshCw />}
            {pending ? "Writing…" : briefing ? "Refresh" : "Write summary"}
          </Button>
        }
      />

      <div aria-live="polite">
        {briefing && !briefing.ok && (
          <p className="text-sm text-destructive">{briefing.error ?? "Could not write the summary. Try again."}</p>
        )}

        {briefing?.ok && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-foreground">{briefing.summary}</p>
            {briefing.risks && briefing.risks.length > 0 && (
              <ul className="flex list-disc flex-col gap-1.5 pl-5">
                {briefing.risks.map((risk, i) => (
                  <li key={i} className="text-sm text-muted-foreground">
                    {risk}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              {briefing.source === "LLM" ? "Written by Manasik Copilot" : "Written from fixed rules, without AI"}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
