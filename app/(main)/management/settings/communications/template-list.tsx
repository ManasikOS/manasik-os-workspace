"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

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
        ? { title: "Email Templates", description: "Reusable email subjects and messages with customer and booking variables.", bare: true as const }
        : { section: emailOnly ? ("email" as const) : ("communications" as const) })}
      action={canEdit && (
        <Button onClick={() => setEditing("new")}>
          <Plus /> New template
        </Button>
      )}
    >
      {templates.length === 0 && (
        <Card><SettingsEmptyState>No templates yet.</SettingsEmptyState></Card>
      )}

      {[...grouped.entries()].map(([category, items]) => (
          <SettingsGroup key={category} title={TEMPLATE_CATEGORY_LABELS[category]}>
            <ul className="divide-y divide-border/20">
              {items.map((template) => (
                <li key={template.id} className={`${UI_ROW.split} py-2.5`}>
                  <div className={`${UI_STACK.xs} min-w-0`}>
                    <span className={`${UI_TEXT.bodyStrong} wrap-anywhere`}>{template.name}</span>
                    <div className={UI_ROW.actions}>
                      <ToneBadge tone="info" label={TEMPLATE_CHANNEL_LABELS[template.channel]} />
                      <ToneBadge tone="neutral" label={TEMPLATE_AUDIENCE_LABELS[template.audience]} />
                      {!template.is_active && <ToneBadge tone="warning" label="Inactive" />}
                    </div>
                  </div>
                  {canEdit && (
                    <Button variant="outline" size="sm" className="max-sm:min-h-11" aria-label={`Edit ${template.name}`} onClick={() => setEditing(template)}>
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
