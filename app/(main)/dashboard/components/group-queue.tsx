import { useTranslations } from "next-intl";
import Link from "next/link";

import { UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";

/** The groups behind a status chart, soonest departure first, each with its next step. */
export default function GroupQueue({
  href,
  tab,
  groups,
  total,
}: {
  /** The module page, for "view all". */
  href: string;
  /** The departure group tab a row opens, so the click lands on that group's records. */
  tab: "documents";
  groups: { groupId: string; groupName: string; daysToDeparture: number; action: string; blockers: string[] }[];
  /** Groups needing action in all — `groups` is only the first few. */
  total: number;
}) {
  const t = useTranslations("dashboard.queue");
  if (groups.length === 0) return <p className={UI_TEXT.bodyMuted}>{t("none")}</p>;

  return (
    <>
      <ul className="flex flex-col divide-y divide-border/40 border-t border-border/40">
        {groups.map((group) => (
          <li key={group.groupId}>
            <Link href={`/departure-groups/${group.groupId}?tab=${tab}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/40">
              <span className="min-w-0">
                <span className={cn(UI_TEXT.label, "block truncate")}>{group.groupName}</span>
                <span className={cn(UI_TEXT.micro, "block truncate")}>
                  {t("inDays", { count: group.daysToDeparture })}
                  {group.blockers.length > 0 && ` · ${group.blockers.join(" · ")}`}
                </span>
              </span>
              <span className={cn(UI_TEXT.label, "shrink-0 rounded-full bg-muted/60 px-2.5 py-1")}>{group.action}</span>
            </Link>
          </li>
        ))}
      </ul>
      {total > groups.length && (
        <Link href={href} className={cn(UI_TEXT.labelMuted, "hover:text-foreground")}>
          {t("viewAll", { count: total })}
        </Link>
      )}
    </>
  );
}
