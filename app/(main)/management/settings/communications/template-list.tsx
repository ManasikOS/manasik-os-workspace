"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui/tone-badge";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import {
  TEMPLATE_AUDIENCE_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_CHANNEL_LABELS,
} from "@/lib/data/settings/settings-copy";
import type { MessageTemplateRow, TemplateCategory } from "@/lib/types/settings";

import { SectionShell } from "../components/section-shell";
import { SettingsEmptyState, SettingsGroup } from "../components/settings-group";
import { TemplateEditorSheet } from "./template-editor-sheet";

export function TemplateList({
  templates,
  canEdit,
  scopedRole,
  emailOnly = false,
  emailSection = false,
  onReload,
}: {
  templates: MessageTemplateRow[];
  canEdit: boolean;
  scopedRole: StaffRole | null;
  emailOnly?: boolean;
  emailSection?: boolean;
  onReload?: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<MessageTemplateRow | null | "new">(null);

  const grouped = useMemo(() => {
    const byCategory = new Map<TemplateCategory, MessageTemplateRow[]>();
    for (const template of templates) {
      const list = byCategory.get(template.category) ?? [];
      list.push(template);
      byCategory.set(template.category, list);
    }
    return byCategory;
  }, [templates]);

  const onSaved = () => { router.refresh(); onReload?.(); };

  return (
    <SectionShell
      {...(emailOnly && !emailSection
        ? { title: "Email Templates", description: "Reusable email subjects and messages with customer and booking variables." }
        : { section: emailOnly ? "email" : "communications" })}
      action={canEdit && (
        <Button variant="secondary" onClick={() => setEditing("new")}>
          <Plus /> New template
        </Button>
      )}
    >
      {templates.length === 0 && (
        <SettingsEmptyState>No templates yet.</SettingsEmptyState>
      )}

      {[...grouped.entries()].map(([category, items]) => (
          <SettingsGroup key={category} title={TEMPLATE_CATEGORY_LABELS[category]}>
            <ul className="flex flex-col gap-1">
              {items.map((template) => (
                <li key={template.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm text-foreground wrap-anywhere">{template.name}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ToneBadge tone="info" label={TEMPLATE_CHANNEL_LABELS[template.channel]} />
                      <ToneBadge tone="neutral" label={TEMPLATE_AUDIENCE_LABELS[template.audience]} />
                      {!template.is_active && <ToneBadge tone="warning" label="Inactive" />}
                    </div>
                  </div>
                  {canEdit && (
                    <Button variant="outline" size="sm" className="min-h-11" aria-label={`Edit ${template.name}`} onClick={() => setEditing(template)}>
                      Edit
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </SettingsGroup>
      ))}

      {canEdit && (
        <TemplateEditorSheet
          template={editing === "new" ? null : editing}
          open={editing !== null}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          scopedRole={scopedRole}
          fixedChannel={emailOnly ? "EMAIL" : undefined}
        />
      )}
    </SectionShell>
  );
}
