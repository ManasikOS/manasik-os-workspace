"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";

import {
  Building2, CheckIcon, ChevronDownIcon, CircleDollarSign, Database,
  LayoutTemplate, Mail, MapPin, MessageSquareText, PackagePlus, Palette,
  Plug, Receipt, Shield, SlidersHorizontal, TriangleAlert, XIcon, type LucideIcon,
} from "lucide-react";
import { WORKSPACE_BACKGROUND } from "@/components/app-shell/workspace-background";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import {
  SETTINGS_SECTION_LABELS,
  visibleSettingsSections,
  type SettingsSectionId,
} from "@/lib/access/settings-access";

import { SectionShell } from "./section-shell";
import { getEmailSectionData } from "../email/actions";
import type { MetaPageChannelCardProps } from "../integrations/meta-page-channel-card";
import type { WhatsAppConnectCardProps } from "../integrations/whatsapp-connect-card";

import {
  getOrganisationSectionData,
  getBranchesSectionData,
  getBrandingSectionData,
  getOperationsSectionData,
  getServiceAddonsSectionData,
  getCommunicationsSectionData,
  getFinanceSectionData,
  getIntegrationsSectionData,
  getWhatsAppTemplatesSectionData,
  getWhatsAppBillingSectionData,
  getSecuritySectionData,
  getDataSectionData,
  getDangerSectionData,
} from "../dialog-actions";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsError } from "./settings-error";

const SECTION_ICONS: Record<SettingsSectionId, LucideIcon> = {
  organisation: Building2,
  branches: MapPin,
  branding: Palette,
  operations: SlidersHorizontal,
  "service-addons": PackagePlus,
  finance: CircleDollarSign,
  communications: MessageSquareText,
  email: Mail,
  "whatsapp-templates": LayoutTemplate,
  "whatsapp-billing": Receipt,
  integrations: Plug,
  security: Shield,
  data: Database,
  danger: TriangleAlert,
};

const SECTION_GROUPS = [
  { label: "Agency", sections: ["organisation", "branches", "branding"] },
  {
    label: "Operations & finance",
    sections: ["operations", "service-addons", "finance"],
  },
  {
    label: "Communications",
    sections: [
      "communications",
      "email",
      "whatsapp-templates",
      "whatsapp-billing",
      "integrations",
    ],
  },
  { label: "Administration", sections: ["security", "data", "danger"] },
] satisfies { label: string; sections: SettingsSectionId[] }[];

type SettingsPageChannelProps = Omit<
  MetaPageChannelCardProps,
  "channel" | "canEdit"
>;

const SECTION_LOADERS: Record<
  SettingsSectionId,
  () => Promise<{ ok: boolean } & Record<string, unknown>>
> = {
  organisation: getOrganisationSectionData,
  branches: getBranchesSectionData,
  branding: getBrandingSectionData,
  operations: getOperationsSectionData,
  "service-addons": getServiceAddonsSectionData,
  communications: getCommunicationsSectionData,
  finance: getFinanceSectionData,
  integrations: getIntegrationsSectionData,
  email: getEmailSectionData,
  "whatsapp-templates": getWhatsAppTemplatesSectionData,
  "whatsapp-billing": getWhatsAppBillingSectionData,
  security: getSecuritySectionData,
  data: getDataSectionData,
  danger: getDangerSectionData,
};

const OrganisationForm = lazy(() =>
  import("../organisation/organisation-form").then((module) => ({
    default: module.OrganisationForm,
  })),
);
const BranchList = lazy(() =>
  import("../branches/branch-list").then((module) => ({
    default: module.BranchList,
  })),
);
const BranchRulesCard = lazy(() =>
  import("../branches/branch-rules-card").then((module) => ({
    default: module.BranchRulesCard,
  })),
);
const BrandingForm = lazy(() =>
  import("../branding/branding-form").then((module) => ({
    default: module.BrandingForm,
  })),
);
const OperationalDefaultsForm = lazy(() =>
  import("../operations/operational-defaults-form").then((module) => ({
    default: module.OperationalDefaultsForm,
  })),
);
const ServiceAddonsManager = lazy(
  () => import("../service-addons/service-addons-manager"),
);
const TemplateList = lazy(() =>
  import("../communications/template-list").then((module) => ({
    default: module.TemplateList,
  })),
);
const FinanceDefaultsForm = lazy(() =>
  import("../finance/finance-defaults-form").then((module) => ({
    default: module.FinanceDefaultsForm,
  })),
);
const IntegrationCard = lazy(() =>
  import("../integrations/integration-card").then((module) => ({
    default: module.IntegrationCard,
  })),
);
const MetaPageChannelCard = lazy(() =>
  import("../integrations/meta-page-channel-card").then((module) => ({
    default: module.MetaPageChannelCard,
  })),
);
const WhatsAppConnectCard = lazy(() =>
  import("../integrations/whatsapp-connect-card").then((module) => ({
    default: module.WhatsAppConnectCard,
  })),
);
const TemplateManager = lazy(() =>
  import("../whatsapp-templates/template-manager").then((module) => ({
    default: module.TemplateManager,
  })),
);
const BillingDashboard = lazy(() =>
  import("../whatsapp-billing/billing-dashboard").then((module) => ({
    default: module.BillingDashboard,
  })),
);
const SecurityForm = lazy(() =>
  import("../security/security-form").then((module) => ({
    default: module.SecurityForm,
  })),
);
const SessionsCard = lazy(() =>
  import("../security/sessions-card").then((module) => ({
    default: module.SessionsCard,
  })),
);
const AuditLogTable = lazy(() =>
  import("../data/audit-log-table").then((module) => ({
    default: module.AuditLogTable,
  })),
);
const ExportCard = lazy(() =>
  import("../data/export-card").then((module) => ({
    default: module.ExportCard,
  })),
);
const ImportCard = lazy(() =>
  import("../data/import-card").then((module) => ({
    default: module.ImportCard,
  })),
);
const RetentionCard = lazy(() =>
  import("../data/retention-card").then((module) => ({
    default: module.RetentionCard,
  })),
);
const DangerActions = lazy(() =>
  import("../danger/danger-actions").then((module) => ({
    default: module.DangerActions,
  })),
);
const EmailSettings = lazy(() =>
  import("../email/email-settings").then((module) => ({
    default: module.EmailSettings,
  })),
);

const SECTION_CODE_LOADERS: Record<SettingsSectionId, () => Promise<unknown>> =
  {
    organisation: () => import("../organisation/organisation-form"),
    branches: () =>
      Promise.all([
        import("../branches/branch-list"),
        import("../branches/branch-rules-card"),
      ]),
    branding: () => import("../branding/branding-form"),
    operations: () => import("../operations/operational-defaults-form"),
    "service-addons": () => import("../service-addons/service-addons-manager"),
    communications: () => import("../communications/template-list"),
    finance: () => import("../finance/finance-defaults-form"),
    integrations: () =>
      Promise.all([
        import("../integrations/integration-card"),
        import("../integrations/meta-page-channel-card"),
        import("../integrations/whatsapp-connect-card"),
      ]),
    email: () => import("../email/email-settings"),
    "whatsapp-templates": () =>
      import("../whatsapp-templates/template-manager"),
    "whatsapp-billing": () => import("../whatsapp-billing/billing-dashboard"),
    security: () =>
      Promise.all([
        import("../security/security-form"),
        import("../security/sessions-card"),
      ]),
    data: () =>
      Promise.all([
        import("../data/audit-log-table"),
        import("../data/export-card"),
        import("../data/import-card"),
        import("../data/retention-card"),
      ]),
    danger: () => import("../danger/danger-actions"),
  };

type SectionEntry =
  | { status: "denied" }
  | { status: "error" }
  | { status: "ready"; data: Record<string, unknown> };

function SettingsSectionSkeleton({ section }: { section: SettingsSectionId }) {
  return (
    <SectionShell section={section}>
      <div role="status">
        <span className="sr-only">Loading settings</span>
        <div className={UI_STACK.page} aria-hidden="true">
          {[0, 1].map((card) => (
            <Card key={card}>
              <Skeleton className="h-5 w-40" />
              <div className="grid gap-3 @xl/settings:grid-cols-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            </Card>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

function preloadSettingsSectionCode(section: SettingsSectionId) {
  void SECTION_CODE_LOADERS[section]().catch(() => undefined);
}

function renderSection(
  section: SettingsSectionId,
  data: Record<string, unknown>,
) {
  switch (section) {
    case "email":
      return <EmailSettings initial={data as never} />;
    case "organisation":
      return (
        <OrganisationForm
          settings={data.settings as never}
          canEdit={data.canEdit as boolean}
        />
      );
    case "branches":
      return (
        <div className={`${UI_STACK.page} min-w-0`}>
          <BranchList
            branches={data.branches as never}
            managers={data.managers as never}
            canEdit={data.canEdit as boolean}
          />
          <BranchRulesCard
            rules={data.branchRules as never}
            canEdit={data.canEdit as boolean}
          />
        </div>
      );
    case "branding":
      return (
        <BrandingForm
          settings={data.settings as never}
          logoUrl={data.logoUrl as string | null}
          canEdit={data.canEdit as boolean}
        />
      );
    case "operations":
      return (
        <OperationalDefaultsForm
          settings={data.settings as never}
          canEdit={data.canEdit as boolean}
        />
      );
    case "service-addons":
      return (
        <ServiceAddonsManager
          addons={data.addons as never}
          canEdit={data.canEdit as boolean}
        />
      );
    case "communications":
      return (
        <TemplateList
          templates={data.templates as never}
          canEdit={data.canEdit as boolean}
          scopedRole={data.scopedRole as never}
        />
      );
    case "finance":
      return (
        <FinanceDefaultsForm
          settings={data.settings as never}
          canEdit={data.canEdit as boolean}
        />
      );
    case "integrations": {
      const whatsapp = data.whatsapp as WhatsAppConnectCardProps;
      const otherIntegrations = data.otherIntegrations as { id: string }[];
      return (
        <SectionShell section="integrations">
          <div className="grid min-w-0 grid-cols-1 gap-4 @3xl/settings:grid-cols-2">
            <WhatsAppConnectCard {...whatsapp} />
            {/* Each Meta channel has its own card and its own sign-in, exactly as on the Integrations page. */}
            <MetaPageChannelCard
              channel="MESSENGER"
              {...(data.messenger as SettingsPageChannelProps)}
              canEdit={data.canEdit as boolean}
            />
            <MetaPageChannelCard
              channel="INSTAGRAM"
              {...(data.instagram as SettingsPageChannelProps)}
              canEdit={data.canEdit as boolean}
            />
            {otherIntegrations.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration as never}
                canEdit={data.canEdit as boolean}
              />
            ))}
          </div>
        </SectionShell>
      );
    }
    case "whatsapp-templates":
      return (
        <TemplateManager
          templates={data.templates as never}
          canEdit={data.canEdit as boolean}
          connected={data.connected as boolean}
        />
      );
    case "whatsapp-billing":
      return (
        <SectionShell section="whatsapp-billing">
          <BillingDashboard
            summary={data.summary as never}
            budget={data.budget as never}
            tiers={data.tiers as never}
            canEditBudget={data.canEditBudget as boolean}
            hasData={data.hasData as boolean}
          />
        </SectionShell>
      );
    case "security":
      return (
        <div className={`${UI_STACK.page} min-w-0`}>
          <SecurityForm
            settings={data.settings as never}
            canEdit={data.canEdit as boolean}
          />
          <SessionsCard
            staff={data.staff as never}
            currentStaffId={data.currentStaffId as string | null}
            canManage={data.canEdit as boolean}
          />
        </div>
      );
    case "data":
      return (
        <SectionShell section="data">
          <section className={`${UI_STACK.md} min-w-0`}>
            <h3 className="font-heading text-base font-medium">Audit log</h3>
            <AuditLogTable rows={data.auditRows as never} />
          </section>
          <ExportCard auditLogRows={data.auditRows as never} />
          <ImportCard />
          {(data.canEditData as boolean) && (
            <RetentionCard
              settings={data.settings as never}
              canEdit={data.canEditData as boolean}
            />
          )}
        </SectionShell>
      );
    case "danger":
      return (
        <SectionShell section="danger">
          <DangerActions
            branches={data.archivableBranches as never}
            portalActive={data.portalActive as boolean}
          />
        </SectionShell>
      );
  }
}

export function SettingsDialog({
  open,
  onOpenChange,
  role,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: StaffRole;
}) {
  const sections = visibleSettingsSections(role);
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(
    sections[0] ?? null,
  );
  const [entries, setEntries] = useState<
    Partial<Record<SettingsSectionId, SectionEntry>>
  >({});
  // Guards against double-fetching a section whose result hasn't landed in
  // `entries` yet — a ref rather than state, so touching it never itself
  // triggers a render (unlike calling setState synchronously inside the
  // effect body below, which React flags as cascading-render-prone).
  const inFlight = useRef<Set<SettingsSectionId>>(new Set());
  const contentRef = useRef<HTMLDivElement>(null);

  function selectSection(section: SettingsSectionId) {
    if (section === activeSection) return;
    contentRef.current?.scrollTo(0, 0);
    setActiveSection(section);
  }

  useEffect(() => {
    if (!open || !activeSection) return;
    if (entries[activeSection] || inFlight.current.has(activeSection)) return;

    inFlight.current.add(activeSection);
    preloadSettingsSectionCode(activeSection);
    SECTION_LOADERS[activeSection]()
      .then((result) => {
        setEntries((prev) => ({
          ...prev,
          [activeSection]: result.ok
            ? { status: "ready", data: result }
            : { status: "denied" },
        }));
      })
      .catch(() => {
        setEntries((prev) => ({
          ...prev,
          [activeSection]: { status: "error" },
        }));
      })
      .finally(() => {
        inFlight.current.delete(activeSection);
      });
  }, [open, activeSection, entries]);

  function retryActiveSettingsSection() {
    if (!activeSection) return;
    setEntries((previousEntries) => {
      const nextEntries = { ...previousEntries };
      delete nextEntries[activeSection];
      return nextEntries;
    });
  }

  if (!activeSection) return null;

  const entry = entries[activeSection];
  const activeLabel = SETTINGS_SECTION_LABELS[activeSection];
  const groups = SECTION_GROUPS.map(({ label, sections: ids }) => ({
    label,
    sections: ids.filter((id) => sections.includes(id)),
  })).filter((group) => group.sections.length > 0);
  const showNavigation = sections.length > 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[10px] left-[10px] flex h-[calc(100dvh-20px)] w-[calc(100%-20px)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-lg border border-border/60 bg-card p-0 pt-[max(0px,calc(env(safe-area-inset-top)-10px))] pb-[max(0px,calc(env(safe-area-inset-bottom)-10px))] backdrop-blur-none [--ring:var(--foreground)] data-open:animate-none data-closed:animate-none sm:max-w-none [&_button.bg-primary-solid]:text-sidebar-primary dark:[&_button.bg-primary-solid]:text-primary-foreground [&_button.text-primary]:text-foreground"
      >
        <header className={`${UI_ROW.split} shrink-0 border-b border-border/30 px-4 py-2 sm:px-6`}>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription className="sr-only">
            Agency preferences and connected services.
          </DialogDescription>
          <DialogClose
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-11 sm:size-9 sm:min-h-9"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close settings</span>
          </DialogClose>
        </header>

        {showNavigation && (
          <div className="shrink-0 px-4 py-2 sm:px-6 lg:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Settings section: ${activeLabel}`}
                render={
                  <Button
                    variant="outline"
                    className="h-11 w-full justify-between gap-2 bg-background font-normal"
                  />
                }
              >
                <span className="truncate">{activeLabel}</span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="min-w-(--anchor-width) max-w-(--available-width) overscroll-contain bg-popover dark:bg-popover">
                {groups.map((group) => (
                  <DropdownMenuGroup key={group.label} aria-label={group.label}>
                    <DropdownMenuLabel aria-hidden="true">
                      {group.label}
                    </DropdownMenuLabel>
                    {group.sections.map((id) => (
                      <DropdownMenuItem
                        key={id}
                        aria-current={id === activeSection ? "true" : undefined}
                        className="min-h-11 pr-8"
                        onClick={() => selectSection(id)}
                      >
                        {SETTINGS_SECTION_LABELS[id]}
                        {id === activeSection && <CheckIcon aria-hidden="true" className="absolute right-2 size-4" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        <div className="flex min-h-0 flex-1">
          {showNavigation && (
            <nav
              aria-label="Settings sections"
              className="custom-scroll hidden w-60 shrink-0 flex-col gap-5 overflow-y-auto overscroll-contain bg-sidebar px-2 py-3 lg:flex"
            >
              {groups.map((group) => (
                <div
                  key={group.label}
                  role="group"
                  aria-label={group.label}
                >
                  <div
                    aria-hidden="true"
                    className={`${UI_TEXT.labelMuted} px-2.5 py-1`}
                  >
                    {group.label}
                  </div>
                  {group.sections.map((id) => {
                    const Icon = SECTION_ICONS[id];
                    return (
                    <Button
                      key={id}
                      variant="ghost"
                      onClick={() => selectSection(id)}
                      onPointerEnter={() => preloadSettingsSectionCode(id)}
                      onFocus={() => preloadSettingsSectionCode(id)}
                      aria-current={id === activeSection ? "true" : undefined}
                      className={cn(
                        "h-auto min-h-9 w-full justify-start gap-2 whitespace-normal rounded-sm px-2.5 py-2 text-left font-normal hover:bg-primary/10",
                        id === activeSection &&
                          "bg-primary/15 font-medium text-foreground hover:bg-primary/15",
                        id === "danger" &&
                          "text-destructive hover:text-destructive",
                        id === "danger" &&
                          id === activeSection &&
                          "bg-destructive/10 dark:bg-destructive/10",
                      )}
                    >
                      <Icon aria-hidden="true" className={id === activeSection && id !== "danger" ? "text-primary" : undefined} />
                      <span>{SETTINGS_SECTION_LABELS[id]}</span>
                    </Button>
                    );
                  })}
                </div>
              ))}
            </nav>
          )}

          <div
            ref={contentRef}
            role="region"
            aria-label={activeLabel}
            tabIndex={0}
            className="custom-scroll min-w-0 flex-1 overflow-y-auto overscroll-contain scroll-pb-24 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <div className={cn("min-h-full px-4 pb-5 pt-5 sm:px-6 lg:px-10 lg:pt-6", WORKSPACE_BACKGROUND)}>
            {!entry ? (
              <SettingsSectionSkeleton section={activeSection} />
            ) : entry.status === "denied" ? (
              <SectionShell section={activeSection}>
                <Card>
                  <p role="status" className={UI_TEXT.bodyMuted}>
                    Your role does not have access to this section.
                  </p>
                </Card>
              </SectionShell>
            ) : entry.status === "error" ? (
              <SectionShell section={activeSection}>
                <div className={UI_STACK.md}>
                  <SettingsError>Couldn’t load these settings.</SettingsError>
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={retryActiveSettingsSection}
                  >
                    Try again
                  </Button>
                </div>
              </SectionShell>
            ) : (
              <Suspense
                fallback={<SettingsSectionSkeleton section={activeSection} />}
              >
                {renderSection(activeSection, entry.data)}
              </Suspense>
            )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
