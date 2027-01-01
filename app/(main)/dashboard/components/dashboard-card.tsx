import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UI_ICON, UI_STACK } from "@/design-tokens";
import { cn } from "@/lib/utils";

/** The one card every dashboard block sits in: the shared `Card` and `SectionHeading`, plus a door into the module. */
export default function DashboardCard({
  title,
  description,
  href,
  hrefLabel,
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  hrefLabel?: string;
  children: ReactNode;
}) {
  const t = useTranslations("dashboard");
  return (
    <Card className={cn(UI_STACK.card, "h-full min-w-0")}>
      <SectionHeading
        title={title}
        description={description}
        act={
          href && (
            <Button variant="link" size="sm" className="h-5 gap-1 p-0" nativeButton={false} render={<Link href={href} />}>
              {hrefLabel ?? t("viewAll")}
              <ArrowRight className={cn(UI_ICON.sm, "rtl:rotate-180")} />
            </Button>
          )
        }
      />
      {children}
    </Card>
  );
}
