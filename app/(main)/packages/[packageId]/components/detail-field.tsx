import React from "react";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import SectionHeading from "@/components/shared/section-heading";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

export function DetailSection({
  title,
  act,
  children,
  className,
}: {
  title: string;
  act?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <SectionHeading title={title} act={act} />
      {children}
    </Card>
  );
}

export function Field({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className={`${UI_STACK.xxs} min-w-0`}>
      <dt className={UI_TEXT.caption}>{label}</dt>
      <dd className={`${UI_TEXT.bodyStrong} whitespace-pre-line wrap-break-word`}>
        {value || "—"}
      </dd>
    </div>
  );
}

export function FieldGrid({ children }: { children: React.ReactNode }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {children}
    </dl>
  );
}

/** Records inside a section: divided rows, so cards are never nested. */
export function RowList({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-col divide-y divide-border/30">{children}</ul>;
}

export function Row({
  title,
  meta,
  aside,
  children,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className={`${UI_ROW.split} py-2.5 first:pt-0 last:pb-0`}>
      <div className={`${UI_STACK.xxs} min-w-0`}>
        <p className={UI_TEXT.bodyStrong}>{title}</p>
        {meta && <p className={UI_TEXT.meta}>{meta}</p>}
        {children}
      </div>
      {aside && <div className="shrink-0 text-right">{aside}</div>}
    </li>
  );
}

export function TabEmpty({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return <EmptyState title={title} description={description} />;
}
