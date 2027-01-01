"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import PageHeader from "@/components/shared/page-header";
import { useProgressRouter } from "@/hooks/use-progress-router";
import type { StaffRole } from "@/lib/access/departure-groups-access";

import type { PackageTemplateOption } from "../../types";
import { GroupEditorWorkspace } from "./group-editor-workspace";
import { UI_STACK } from "@/design-tokens";

interface GroupEditorScreenProps {
  templates: PackageTemplateOption[];
  role: StaffRole;
  branches: string[];
  /** From `?template=<id>`, already checked against `templates`. */
  initialTemplateId: string | null;
}

/**
 * The page that creates a departure group: a heading, then the editor. Cancel
 * and Discard go back to the Departure Groups list; a created group opens on
 * its own page.
 */
export default function GroupEditorScreen({
  templates,
  role,
  branches,
  initialTemplateId,
}: GroupEditorScreenProps) {
  const say = useDataLabel();
  const router = useProgressRouter();

  return (
    <div className={`${UI_STACK.card} mx-auto w-full pb-6`}>
      <PageHeader
        title={say("Create departure group")}
        subTitle={say("Create a live group from a package template. Defaults are copied and can be adjusted.")}
        breadcrumb={[
          { title: say("Home"), link: "/dashboard" },
          { title: say("Departure Groups"), link: "/departure-groups" },
          { title: say("New"), link: "/departure-groups/new" },
        ]}
        action={null}
      />

      <GroupEditorWorkspace
        templates={templates}
        role={role}
        branches={branches}
        initialTemplateId={initialTemplateId}
        onClose={() => router.push("/departure-groups")}
        onCreated={(groupId) => {
          router.push(`/departure-groups/${groupId}`);
        }}
      />
    </div>
  );
}
