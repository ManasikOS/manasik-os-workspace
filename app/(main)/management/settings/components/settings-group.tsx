import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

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
    <Card className="min-w-0 gap-4 p-4 sm:px-6 sm:py-5">
      <div className="space-y-1">
        <h3 className="font-heading text-xl font-medium tracking-tight">{title}</h3>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

export function SettingsEmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="text-sm text-muted-foreground">
      {children}
    </div>
  );
}
