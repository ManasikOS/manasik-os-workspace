import type React from "react";
import PageHeader from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { SETTINGS_SECTION_LABELS, type SettingsSectionId } from "@/lib/access/settings-access";

const descriptions: Record<SettingsSectionId, string> = {
  organisation: "Agency details used in customer communications and documents.",
  branches: "Office locations, branch managers and rules for working across branches.",
  branding: "Your logo, brand details and what pilgrims can see in their portal.",
  operations: "Defaults for departure groups, documents and readiness checks.",
  "service-addons": "Optional services you can add to packages.",
  communications: "Reusable messages for booking and travel updates.",
  finance: "Currency, payment terms, invoice details and receiving accounts.",
  integrations: "Connect and manage the services used by your agency.",
  email: "Manage email delivery and reusable messages.",
  "whatsapp-templates": "Meta-approved messages for contacting customers outside the 24-hour service window.",
  "whatsapp-billing": "View WhatsApp usage, costs and budget alerts.",
  security: "Manage staff access and active sessions.",
  data: "Review changes and manage agency data and retention.",
  danger: "Actions here require a typed confirmation.",
};

type SectionHeadingProps =
  | { section: SettingsSectionId; title?: never; description?: never }
  | { section?: never; title: string; description?: string };

export function SectionShell({
  section,
  title,
  description,
  children,
  footer,
  action,
}: SectionHeadingProps & {
  children: React.ReactNode;
  footer?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const actions = action && <div className="flex shrink-0 flex-wrap items-center gap-2 [&_button]:min-h-11">{action}</div>;
  const footerContent = footer && (
    <div className="flex flex-wrap items-center justify-end gap-3 [&_button]:min-h-11">
      {footer}
    </div>
  );

  if (!section) {
    return (
      <Card className="@container/settings min-w-0 p-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-heading text-xl font-medium tracking-tight">{title}</h3>
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
        {children}
        {footerContent}
      </Card>
    );
  }

  return (
    <section className="@container/settings flex min-w-0 flex-col gap-6">
      <PageHeader
        title={SETTINGS_SECTION_LABELS[section]}
        subTitle={descriptions[section]}
        action={
          (actions || footerContent) && (
            <div className="flex flex-wrap items-center gap-3">
              {actions}
              {footerContent}
            </div>
          )
        }
      />
      {children}
    </section>
  );
}
