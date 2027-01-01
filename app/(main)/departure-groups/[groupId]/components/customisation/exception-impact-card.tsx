import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import Link from "next/link";

import SectionHeading from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

import type { ImpactArea } from "./exception-impact";

export default function ExceptionImpactCard({
  areas,
  departureGroupId,
  onNavigate,
}: {
  areas: ImpactArea[];
  departureGroupId: string;
  onNavigate: () => void;
}) {
  const td = useTranslations("detail");
  const say = useDataLabel();
  return (
    <Card className={`${UI_STACK.md} min-h-fit bg-transparent`}>
      <SectionHeading title={say("Impact of changes")} />
      <dl className="divide-y divide-border/40">
        {areas.map((area) => (
          <div key={area.key} className="py-2 first:pt-0 last:pb-0">
            <div className={UI_ROW.split}>
              <dt className={UI_TEXT.bodyStrong}>{say(area.label)}</dt>
              <Link
                href={`/departure-groups/${departureGroupId}?tab=${area.tab}`}
                onClick={onNavigate}
                aria-label={td("openArea", { label: say(area.linkLabel) })}
                className="shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {area.linkLabel}
              </Link>
            </div>
            <dd className={UI_TEXT.meta}>{area.current}</dd>
            {area.changes.map((change, index) => (
              <dd key={index} className={UI_TEXT.body}>
                {change}
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </Card>
  );
}
