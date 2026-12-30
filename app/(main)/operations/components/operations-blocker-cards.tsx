"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Card } from "@/components/ui/card";
import SectionHeading from "@/components/shared/section-heading";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { canOpenOperationsTab } from "@/lib/access/operations-access";

import { deriveOperationsBlockerCards } from "../blocker-cards";
import { useOperations } from "../operations-store";
import type { OperationsTabId } from "../types";

/**
 * "What needs attention": one row per blocker type the viewer may act on.
 * Each row only opens the queue that resolves it; it never shows a
 * mini-workflow of its own.
 */
export default function OperationsBlockerCards({
  onOpenTab,
}: {
  onOpenTab: (tab: OperationsTabId) => void;
}) {
  const { snapshot, supportCases, canOpenDocuments, canOpenVisa, can } = useOperations();
  const [now] = useState(() => Date.now());

  const cards = useMemo(
    () =>
      deriveOperationsBlockerCards({
        flights: snapshot.flights,
        accommodations: snapshot.accommodations,
        transports: snapshot.transports,
        groups: snapshot.groups,
        supportCases,
        canOpenDocuments,
        canOpenVisa,
        now,
      }).filter((card) => !("tab" in card.destination) || canOpenOperationsTab(can, card.destination.tab)),
    [snapshot, supportCases, canOpenDocuments, canOpenVisa, now, can],
  );

  return (
    <div className={UI_STACK.md}>
      <SectionHeading title="What needs attention" />
      <Card className="gap-0">
        <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {cards.map((card) => {
            const body = (
              <>
                <span className={card.count > 0 ? UI_TEXT.body : UI_TEXT.bodyMuted}>{card.label}</span>
                <span
                  className={
                    card.count > 0 ? `${UI_TEXT.figure} font-semibold` : `${UI_TEXT.meta} opacity-60`
                  }
                >
                  {card.count > 0 ? card.count : "Clear"}
                </span>
              </>
            );
            const rowClass =
              "flex w-full items-center justify-between gap-3 rounded-sm py-2.5 text-left hover:bg-muted/50";
            return (
              <li key={card.id} className="border-b border-border/40">
                {"href" in card.destination ? (
                  <Link href={card.destination.href} className={rowClass} title={card.hint}>
                    {body}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={rowClass}
                    title={card.hint}
                    onClick={() => onOpenTab((card.destination as { tab: OperationsTabId }).tab)}
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
