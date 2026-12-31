import type { ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";

/** One card of related settings, headed one step below the tab's own title. */
export function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <Card className="min-w-0 p-4 sm:px-6 sm:py-5">
      <CardHeader>
        <CardTitle>
          <h3>{title}</h3>
        </CardTitle>
        {description && (
          <CardDescription className={UI_TEXT.meta}>{description}</CardDescription>
        )}
      </CardHeader>
      {children && (
        <CardContent className={cn(UI_STACK.card, "min-w-0")}>{children}</CardContent>
      )}
    </Card>
  );
}

export function SettingsEmptyState({ children }: { children: ReactNode }) {
  return <p className={cn(UI_TEXT.bodyMuted, "py-2 text-center")}>{children}</p>;
}
