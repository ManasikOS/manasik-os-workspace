"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToneBadge } from "@/components/ui/tone-badge";
import { BRANCH_STATUS_LABELS } from "@/lib/data/settings/settings-copy";
import type { BranchDirectoryRow } from "@/lib/types/settings";
import type { Tone } from "@/lib/ui/tone";

import { SectionShell } from "../components/section-shell";
import { SettingsEmptyState } from "../components/settings-group";
import { BranchSheet } from "./branch-sheet";
import { Edit2 } from "reicon-react";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: "success",
  INACTIVE: "neutral",
  ARCHIVED: "neutral",
};

export function BranchList({
  branches,
  managers,
  canEdit,
}: {
  branches: BranchDirectoryRow[];
  managers: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<BranchDirectoryRow | null | "new">(
    null,
  );

  const onSaved = () => router.refresh();

  return (
    <SectionShell
      section="branches"
      action={canEdit && (
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add branch
        </Button>
      )}
    >
      {branches.length > 0 ? (
      <Card className="p-0">
      <ul className="divide-y divide-border/20">
        {branches.map((branch) => (
          <li
            key={branch.id}
            className="flex min-w-0 items-center justify-between gap-3 px-4 py-3"
          >
            <div className={`${UI_STACK.xs} min-w-0`}>
              <div className={UI_ROW.actions}>
                <span className={`${UI_TEXT.bodyStrong} wrap-anywhere`}>
                  {branch.name}
                </span>
                <ToneBadge
                  tone={STATUS_TONE[branch.status]}
                  label={BRANCH_STATUS_LABELS[branch.status]}
                />
                {branch.is_primary && (
                  <ToneBadge tone="brand" label="Primary branch" />
                )}
              </div>
              <span className={UI_TEXT.meta}>
                Staff: {branch.staff_count} · Active Groups:{" "}
                {branch.active_group_count}
                {branch.manager_name
                  ? ` · Manager: ${branch.manager_name}`
                  : ""}
              </span>
            </div>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="max-sm:size-11"
                aria-label={`Edit ${branch.name}`}
                title={`Edit ${branch.name}`}
                onClick={() => setEditing(branch)}
              >
                <Edit2 size={16} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      </Card>
      ) : <Card><SettingsEmptyState>No branches yet.</SettingsEmptyState></Card>}

      {canEdit && (
        <BranchSheet
          branch={editing === "new" ? null : editing}
          managers={managers}
          open={editing !== null}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </SectionShell>
  );
}
