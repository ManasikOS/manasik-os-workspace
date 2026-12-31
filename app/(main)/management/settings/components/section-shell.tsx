import type React from "react";
import SectionHeading from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { UI_ROW, UI_STACK } from "@/design-tokens";
import { SETTINGS_SECTION_LABELS, type SettingsSectionId } from "@/lib/access/settings-access";
import { cn } from "@/lib/utils";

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
  | { section: SettingsSectionId; title?: never; description?: never; bare?: never }
  | {
      section?: never;
      title: string;
      description?: string;
      /** Heading over its own cards, rather than one card around the content. */
      bare?: boolean;
    };

/**
 * One settings tab (`section`), or a named block within a tab (`title`). Both
 * carry the same heading a Departure Groups tab does.
 */
export function SectionShell({
  section,
  title,
  description,
  bare,
  children,
  footer,
  action,
}: SectionHeadingProps & {
  children: React.ReactNode;
  footer?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const controls = (action || footer) && (
    <div className={cn(UI_ROW.actions, "justify-end sm:flex-nowrap max-sm:[&_button]:min-h-11")}>
      {action}
      {footer}
    </div>
  );
  const heading = (
    <SectionHeading
      title={section ? SETTINGS_SECTION_LABELS[section] : title}
      description={section ? descriptions[section] : description}
      act={controls || undefined}
    />
  );

  if (!section && !bare) {
    return (
      <Card className="@container/settings min-w-0 p-4 sm:px-6 sm:py-5">
        {heading}
        {children}
      </Card>
    );
  }

  return (
    <section className={cn(UI_STACK.page, "@container/settings min-w-0")}>
      {heading}
      {children}
    </section>
  );
}
