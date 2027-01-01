"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import PageHeader from "@/components/shared/page-header";
import { useProgressRouter } from "@/hooks/use-progress-router";
import type { LeadPackageRow, StaffRow } from "@/lib/types/leads";

import { LeadEditorWorkspace } from "./lead-editor-workspace";
import { UI_STACK } from "@/design-tokens";

interface LeadEditorScreenProps {
  currentStaffId: string;
  staffOptions: StaffRow[];
  packages: LeadPackageRow[];
}

/**
 * The page that adds a lead: a heading, then the editor. Cancel and Discard
 * go back to the Leads list; a created lead opens in the list's drawer.
 */
export default function LeadEditorScreen({
  currentStaffId,
  staffOptions,
  packages,
}: LeadEditorScreenProps) {
  const say = useDataLabel();
  const router = useProgressRouter();

  return (
    <div className={`${UI_STACK.card} mx-auto w-full pb-6`}>
      <PageHeader
        title={say("Add lead")}
        subTitle={say("Capture a new enquiry and schedule the first follow-up")}
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Leads", link: "/leads" },
          { title: "New", link: "/leads/new" },
        ]}
        action={null}
      />

      <LeadEditorWorkspace
        currentStaffId={currentStaffId}
        staffOptions={staffOptions}
        packages={packages}
        onClose={() => router.push("/leads")}
        onCreated={(leadId) =>
          router.push(leadId ? `/leads?open=${leadId}` : "/leads")
        }
      />
    </div>
  );
}
