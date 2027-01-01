"use client";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  BrainCircuit,
  CalendarCheck,
  ChartNoAxesCombined,
  ClipboardCheck,
  ContactRound,
  FileSignature,
  FileStack,
  FolderCheck,
  Gift,
  LayoutDashboard,
  LucideIcon,
  Megaphone,
  MessageSquare,
  MessageSquareWarning,
  Package,
  PlaneTakeoff,
  Speaker,
  Sparkles,
  Stamp,
  Users,
  UsersRound,
  Wallet,
  ChevronsUpDown,
  Languages,
  Loader2Icon,
  LogOut,
  Banknote,
} from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { useNavLabel } from "@/lib/i18n/use-nav-label";
import { LanguageMenuItems } from "@/components/app-shell/language-switcher";
import { useState, useTransition, type ComponentProps } from "react";
import { forgetEverything } from "@/lib/session-memory";
import { signOutAction } from "@/app/(auth)/actions";
import { AgencySwitcher } from "@/components/app-shell/agency-switcher";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import type { AgencyMembership } from "@/lib/data/departure-groups/departure-groups";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { capabilitiesFor } from "@/lib/access/departure-groups-access";
import { capabilitiesForDocuments } from "@/lib/access/documents-access";
import { capabilitiesForFinance } from "@/lib/access/finance-access";
import { capabilitiesForPayroll } from "@/lib/access/payroll-access";
import { capabilitiesForAiAgent } from "@/lib/access/ai-agent-access";
import { capabilitiesForLeads } from "@/lib/access/leads-access";
import { capabilitiesForOperations } from "@/lib/access/operations-access";
import { capabilitiesForPackages } from "@/lib/access/packages-access";
import { capabilitiesForPilgrims } from "@/lib/access/pilgrims-access";
import { capabilitiesForReports } from "@/lib/access/reports-access";
import { capabilitiesForSettings } from "@/lib/access/settings-access";
import { capabilitiesForTeam } from "@/lib/access/team-access";
import { capabilitiesForVisa } from "@/lib/access/visa-access";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Moon, Moon3, Settings2, Sun, User } from "reicon-react";
import { lazyDialog } from "@/lib/lazy-dialog";

/**
 * Every item's `visible` is the real capability check for its module, not a
 * hardcoded per-role list — same posture as `describeRoleAccess()` in
 * `lib/access/team-access.ts`. A role change that opens a module also opens
 * its sidebar entry, with nothing to keep in sync by hand.
 *
 * Grouping mirrors the target information architecture (Home / Grow / Sell /
 * Operate / Finance / Relationships / Insights). Items with no capability
 * module of their own yet (Campaigns, Quotes, Readiness Center's siblings,
 * Finance Overview and friends, Relationships portals, Analytics, AI
 * Insights, ...) are structured placeholders — see
 * `components/shared/coming-soon-page.tsx` — and are visible to every signed-in
 * role until a real module (and capability set) is built for them.
 */
export function AppSidebar({
  role,
  memberships = [],
  name,
  email,
  staffId,
}: {
  role: StaffRole;
  memberships?: AgencyMembership[];
  name?: string | null;
  email?: string | null;
  staffId?: string | null;
}) {
  const [vaultOpen, setVaultOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  const { theme, setTheme } = useTheme();
  const tLanguage = useTranslations("language");
  const t = useTranslations("shell");
  const navLabel = useNavLabel();
  // The phone's slide-over closes once something in it is chosen; desktop's sidebar does not use this.
  const { setOpenMobile } = useSidebar();
  const [signingOut, startSignOut] = useTransition();
  const canViewSettings = capabilitiesForSettings(role).viewModule;

  const overview: NavItem = {
    title: "Dashboard",
    icon: LayoutDashboard,
    url: "/dashboard",
    visible: true,
    desc: "Manage",
  };

  const grow: NavItem[] = [
    {
      title: "Leads",
      icon: MessageSquare,
      url: "/leads",
      visible: capabilitiesForLeads(role).viewModule,
      desc: "Add, manage Leads",
    },
    {
      title: "Campaigns",
      icon: Megaphone,
      url: "/campaigns",
      visible: capabilitiesForLeads(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Audiences",
      icon: UsersRound,
      url: "/audiences",
      visible: capabilitiesForLeads(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Document Vault",
      icon: FileStack,
      url: "/vault",
      // Every signed-in role can browse/download the vault; upload/delete is gated inside the dialog itself.
      visible: true,
      desc: "Passports, visas, tickets, receipts, brochures",
      onClick: () => setVaultOpen(true),
    },
    {
      title: "Referrals",
      icon: Gift,
      url: "/referrals",
      visible: capabilitiesForLeads(role).viewModule,
      desc: "Manage",
    },
  ];

  const sell: NavItem[] = [
    {
      title: "Quotes",
      icon: FileSignature,
      url: "/quotes",
      visible:
        capabilitiesForLeads(role).viewModule &&
        capabilitiesForLeads(role).viewQuotes,
      desc: "Manage",
    },
    {
      title: "Bookings",
      icon: CalendarCheck,
      url: "/bookings",
      visible: capabilitiesFor(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Pilgrims",
      icon: ContactRound,
      url: "/pilgrims",
      visible: capabilitiesForPilgrims(role).viewModule,
      desc: "View, create & manage pilgrims",
    },
    {
      title: "Packages",
      icon: Package,
      url: "/packages",
      visible: capabilitiesForPackages(role).viewModule,
      desc: "Create, manage packages",
    },
    {
      title: "Departure Groups",
      icon: PlaneTakeoff,
      url: "/departure-groups",
      visible: capabilitiesFor(role).viewModule,
      desc: "Create, manage departure groups",
    },
  ];

  const operate: NavItem[] = [
    {
      title: "Operations",
      icon: ClipboardCheck,
      url: "/operations",
      visible: capabilitiesForOperations(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Documents",
      icon: FolderCheck,
      url: "/documents",
      visible: capabilitiesForDocuments(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Visa Operations",
      icon: Stamp,
      url: "/visa",
      visible: capabilitiesForVisa(role).viewModule,
      desc: "Manage",
    },
  ];

  const finance: NavItem[] = [
    {
      title: "Finance Overview",
      icon: Wallet,
      url: "/finance",
      visible: capabilitiesForFinance(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Payroll",
      icon: Banknote,
      url: "/payroll",
      visible: capabilitiesForPayroll(role).viewModule,
      desc: "Manage",
    },
  ];

  const insights: NavItem[] = [
    {
      title: "Reports",
      icon: ChartNoAxesCombined,
      url: "/reports",
      visible: capabilitiesForReports(role).viewModule,
      desc: "Manage",
    },
    {
      title: "Analytics",
      icon: BarChart3,
      url: "/analytics",
      visible: capabilitiesForReports(role).viewOverview,
      desc: "Manage",
    },
    {
      title: "AI Insights",
      icon: BrainCircuit,
      url: "/ai-insights",
      visible: capabilitiesForReports(role).viewOverview,
      desc: "Manage",
    },
  ];
  // Same rule as the sidebar: an entry shows only when its page would open for this role.
  const accountLinks = [
    {
      title: "Profile",
      icon: User,
      url: `/management/team/${staffId}`,
      visible: Boolean(staffId),
    },
    {
      title: "Announcements",
      icon: Speaker,
      url: "/relationships/announcements",
      visible: true,
    },
    {
      title: "Feedback",
      icon: MessageSquareWarning,
      url: "/relationships/feedback-complaints",
      visible: capabilitiesForPilgrims(role).viewModule,
    },
    {
      title: "Manasik Copilot",
      icon: Sparkles,
      url: "/management/ai-agent",
      visible: capabilitiesForAiAgent(role).viewModule,
    },
    {
      title: "Team",
      icon: Users,
      url: "/management/team",
      visible: capabilitiesForTeam(role).viewModule,
    },
  ];
  const adminBar = [
    { title: "Home", link: [overview] },
    { title: "Grow", link: grow },
    { title: "Sell", link: sell },
    { title: "Operate", link: operate },
    { title: "Finance", link: finance },
    { title: "Insights", link: insights },
  ]
    .map((section) => ({
      ...section,
      link: section.link.filter((item) => item.visible),
    }))
    .filter((section) => section.link.length > 0);
  return (
    <>
    <Sidebar collapsible="icon" className="gap-0 py-0 h-full">
      <SidebarHeader className="overflow-hidden">
        {/* <Logo className="w-20 h-auto group-data-[collapsible=icon]:hidden" /> */}
        <AgencySwitcher memberships={memberships} />
      </SidebarHeader>
      <SidebarContent className="gap-0 py-0">
        {adminBar.map((section, index) => (
          <SidebarGroup
            className="flex flex-col gap-0.5"
            key={index}
            title={navLabel(section.title)}
          >
            <SidebarGroupLabel>{navLabel(section.title)}</SidebarGroupLabel>
            {section.link.map((link, linkIndex) => (
              <NavItem key={linkIndex} item={link} collapsed={false} />
            ))}
          </SidebarGroup>
        ))}
        <SidebarGroup />
      </SidebarContent>
      <SidebarFooter>
        <DropdownMenu>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenuTrigger
                render={<SettingsProfileLink profileName={name} email={email} />}
              />
            </SidebarMenuItem>
          </SidebarMenu>
          <DropdownMenuContent>
            <DropdownMenuLabel>{t("myAccount")}</DropdownMenuLabel>
            {accountLinks
              .filter((link) => link.visible)
              .map(({ title, url, icon: Icon }) => (
                <DropdownMenuItem
                  key={url}
                  render={<Link href={url} prefetch={false} />}
                  onClick={() => setOpenMobile(false)}
                >
                  <Icon size={10} /> {navLabel(title)}
                </DropdownMenuItem>
              ))}

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Moon3 size={10} /> {t("theme")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem selected={theme === "light"} onClick={() => setTheme("light")}>
                  <Sun size={10} /> {t("light")}
                </DropdownMenuItem>
                <DropdownMenuItem selected={theme === "dark"} onClick={() => setTheme("dark")}>
                  <Moon size={10} /> {t("dark")}
                </DropdownMenuItem>
                <DropdownMenuItem selected={theme === "system"} onClick={() => setTheme("system")}>
                  <Sun size={10} /> {t("system")}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Languages size={10} /> {tLanguage("label")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <LanguageMenuItems />
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            {canViewSettings && (
              <DropdownMenuItem
                onClick={() => {
                  setOpenMobile(false);
                  setHasOpenedSettings(true);
                  setSettingsOpen(true);
                }}
              >
                <Settings2 size={10} /> {t("settings")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              disabled={signingOut}
              closeOnClick={false}
              onClick={() => {
                forgetEverything();
                startSignOut(() => signOutAction());
              }}
            >
              {signingOut ? (
                <Loader2Icon size={10} className="animate-spin" />
              ) : (
                <LogOut size={10} />
              )}{" "}
              {t(signingOut ? "signingOut" : "signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
      {/* Outside the sidebar: a phone unmounts its contents when it closes. */}
        {hasOpenedSettings && (
          <SettingsDialog
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            role={role}
          />
        )}
        {vaultOpen && (
          <VaultDialog open={vaultOpen} onOpenChange={setVaultOpen} role={role} mode="manage" />
        )}
    </>
  );
}

/**
 * The Settings dialog pulls in about twenty forms (charts, validation, tables).
 * Importing it statically put all of that in the JavaScript of every page,
 * because the sidebar is on every page. It is loaded only when Settings is
 * opened, and warmed on hover so the click still feels instant.
 */
const loadSettingsDialog = () =>
  Promise.all([
    import("@/app/(main)/management/settings/components/settings-dialog"),
    import("@/app/(main)/management/settings/organisation/organisation-form"),
  ]).then(([module]) => module.SettingsDialog);
const SettingsDialog = lazyDialog(
  async () => ({ default: await loadSettingsDialog() }),
  { preload: false },
);

/** Same posture as Settings: loaded only when the Document Vault is opened. */
const VaultDialog = lazyDialog(() => import("@/components/vault/vault-dialog"), {
  preload: false,
});

/**
 * Account-menu trigger that also warms the settings code for roles that can
 * open it. The menu item itself remains capability-gated in `AppSidebar`.
 */
function SettingsProfileLink({
  profileName,
  email,
  className,
  onPointerEnter,
  onFocus,
  ...triggerProps
}: {
  profileName?: string | null;
  email?: string | null;
} & Omit<ComponentProps<typeof SidebarMenuButton>, "children" | "name">) {
  const t = useTranslations("shell");
  const displayName = profileName?.trim() || t("account");
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?";

  const avatarRow = (
    <>
      <Avatar className="size-9 shrink-0">
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
        <div className="min-w-0">
          <span className="block truncate text-[14px] font-medium">
            {displayName}
          </span>
          {email && (
            <span className="block truncate text-xs text-muted-foreground">
              {email}
            </span>
          )}
        </div>
        <ChevronsUpDown size={20} className=" shrink-0 text-muted-foreground" />
      </div>
    </>
  );

  return (
    <SidebarMenuButton
      {...triggerProps}
      className={cn(
        "h-13 gap-2.5 rounded-sm transition-colors",
        "hover:bg-muted-foreground/10",
        className,
      )}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        void loadSettingsDialog();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        void loadSettingsDialog();
      }}
    >
      <div className="flex flex-row items-center gap-2.5 w-full">
        {avatarRow}
      </div>
    </SidebarMenuButton>
  );
}

type NavItem = {
  title: string;
  url: string;
  icon: LucideIcon;
  desc: string;
  shortcut?: string;
  visible: boolean;
  /** When set, this item opens a dialog instead of navigating — `url` is still used for the active-state check, so keep it unique. */
  onClick?: () => void;
};
/**
 * Swaps the nav icon for a spinner the instant its link is clicked, until the
 * destination is ready. `useLinkStatus` only works from a child of `<Link>`.
 */
function SidebarNavItemIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  if (pending)
    return (
      <Loader2Icon className="size-5 shrink-0 animate-spin text-primary" />
    );
  return <Icon className="size-5 shrink-0" />;
}

function NavItem({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const isActive = !item.onClick && (pathname === item.url || pathname.startsWith(`${item.url}/`));
  // useLinkStatus() only works nested under next/link's <Link> — a dialog-trigger item never navigates, so it gets a plain icon.
  const Icon = item.icon;
  const navLabel = useNavLabel();
  const inner = (
    <div className="flex flex-row gap-2  w-full justify-between items-center">
      <div className="flex flex-row gap-2 items-center">
        <div className="flex flex-row gap-2  items-start">
          <div className="mt-1 text-xl ">
            {item.onClick ? <Icon className="size-5 shrink-0" /> : <SidebarNavItemIcon icon={item.icon} />}
          </div>

          {!collapsed && (
            <div>
              <span className="line-clamp-1 text-[16px]">{navLabel(item.title)}</span>
            </div>
          )}
        </div>{" "}
      </div>
    </div>
  );

  const button = item.onClick ? (
    <SidebarMenuButton
      className="h-12 gap-3 rounded-sm transition-colors hover:bg-primary/10"
      onClick={() => {
        setOpenMobile(false);
        item.onClick?.();
      }}
    >
      <span className="flex w-full flex-row items-center justify-between gap-3 text-lg">{inner}</span>
    </SidebarMenuButton>
  ) : (
    <SidebarMenuButton
      onClick={() => setOpenMobile(false)}
      className={cn(
        "h-12 gap-3 rounded-sm transition-colors",
        isActive ? "bg-primary/15 dark:bg-primary/5" : "hover:bg-primary/10",
      )}
      render={
        <Link
          href={item.url}
          // Pages are force-dynamic, so a viewport prefetch would render each destination's layout on every page view.
          prefetch={false}
          className={cn(
            "flex w-full flex-row items-center justify-between gap-3 text-lg",
            isActive ? "text-primary" : "",
          )}
          aria-current={isActive ? "page" : undefined}
        >
          {inner}
        </Link>
      }
    ></SidebarMenuButton>
  );

  return <SidebarMenuItem>{button}</SidebarMenuItem>;
}
