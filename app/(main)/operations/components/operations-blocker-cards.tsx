"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Card } from "@/components/ui/card";
import SectionHeading from "@/components/shared/section-heading";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { canOpenOperationsTab } from "@/lib/access/operations-access";
import { TONE_TEXT } from "@/lib/ui/tone";

import { deriveOperationsBlockerCards } from "../blocker-cards";
import { useOperations } from "../operations-store";
import type { OperationsTabId } from "../types";

const COLUMN =
  "group flex h-full w-full flex-col gap-1.5 p-4 text-left transition-colors hover:bg-muted/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";

/**
 * "What needs attention": one column per kind of problem that has something in it, busiest
 * first. Kinds with nothing to do are only counted, so they take no room.
 */
export default function OperationsBlockerCards({
  onOpenTab,
}: {
  onOpenTab: (tab: OperationsTabId, filter?: string) => void;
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
  const active = cards.filter((card) => card.count > 0).reverse().sort((a, b) => b.count - a.count);
  const clear = cards.length - active.length;

  return (
    <div className={UI_STACK.md}>
      <SectionHeading
        title="What needs attention"
        act={
          clear > 0 && (
            <p className={UI_TEXT.meta}>
              {clear} {clear === 1 ? "category" : "categories"} clear
            </p>
          )
        }
      />
      <Card className="gap-0 overflow-hidden p-0">
        {active.length === 0 ? (
          <EmptyState title="Nothing needs attention" />
        ) : (
          <ul className="grid grid-cols-2 lg:grid-cols-4">
            {active.map((card) => {
              const { destination } = card;
              const body = (
                <>
                  <span className={UI_TEXT.meta}>{card.label}</span>
                  <span className={`text-2xl font-semibold tabular-nums ${TONE_TEXT.warning}`}>{card.count}</span>
                  <span className={`${UI_ROW.tight} text-xs text-muted-foreground group-hover:text-foreground`}>
                    {card.action}
                    <ArrowRight className={`${UI_ICON.sm} transition-transform motion-safe:group-hover:translate-x-0.5`} />
                  </span>
                </>
              );
              return (
                // Each cell draws its own top and left rule; the card clips the outer ones.
                <li key={card.id} className="-ml-px -mt-px border-l border-t border-border/40">
                  {"href" in destination ? (
                    <Link href={destination.href} className={COLUMN} title={card.hint}>
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={COLUMN}
                      title={card.hint}
                      onClick={() => onOpenTab(destination.tab, destination.filter)}
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
