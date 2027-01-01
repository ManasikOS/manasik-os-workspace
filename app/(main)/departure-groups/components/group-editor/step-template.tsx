"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Check, TriangleAlert } from "lucide-react";
import { useMemo } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import SearchInput from "@/components/ui/search-input";
import { Switch } from "@/components/ui/switch";
import { useProgressRouter } from "@/hooks/use-progress-router";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import type { PackageTemplateOption } from "../../types";
import { JOURNEY_TYPE_LABELS } from "../../utils";
import { COPY_LABELS } from "./group-editor-model";
import type { GroupEditorForm } from "./use-group-editor-form";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

interface StepTemplateProps {
  form: GroupEditorForm;
  templates: PackageTemplateOption[];
  role: StaffRole;
  /** Shown under the list once the person has pressed Continue without choosing. */
  problem: string | undefined;
}

/** Step 1: pick the package the group is copied from. */
export default function StepTemplate({
  form,
  templates,
  role,
  problem,
}: StepTemplateProps) {
  const say = useDataLabel();
  const router = useProgressRouter();
  const { selected, selectedId, includeDrafts, templateSearch } = form;

  const filtered = useMemo(() => {
    const scoped = includeDrafts
      ? templates
      : templates.filter(
          (template) => template.isOpenForSale || template.id === selectedId,
        );
    const needle = templateSearch.trim().toLowerCase();
    if (!needle) return scoped;
    return scoped.filter((template) =>
      [
        template.name,
        template.code,
        template.category,
        JOURNEY_TYPE_LABELS[template.journeyType],
        template.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [templates, templateSearch, includeDrafts, selectedId]);

  const hasDrafts = templates.some((template) => !template.isOpenForSale);

  return (
    <div className="">
      <div className={`${UI_STACK.card} min-w-0`}>
        {templates.length > 0 ? (
          <SearchInput
            value={form.templateSearch}
            onChange={form.setTemplateSearch}
            placeholder={say("Search package templates by name, code, type, or season...")}
          />
        ) : null}

        {role === "ADMIN" && hasDrafts ? (
          <div className="flex items-center justify-between gap-4 rounded-md border border-border/50 bg-muted/30 px-4 py-2">
            <div>
              <p className="text-sm font-medium">{say("Include drafts")}</p>
              <p className={UI_TEXT.meta}>
                {say("Admin-only. A group started from a Draft template can never itself be put on sale.")}
              </p>
            </div>
            <Switch
              checked={includeDrafts}
              onCheckedChange={form.setIncludeDrafts}
              aria-label={say("Include draft packages")}
            />
          </div>
        ) : null}

        {templates.length === 0 ? (
          <div className={`${UI_STACK.md} items-center py-10 text-center`}>
            <p className={UI_TEXT.bodyMuted}>
              {say("No packages yet. Create a package first, then start a departure group from it.")}
            </p>
            <Button type="button" onClick={() => router.push("/packages/new")}>
              {say("Create package")}
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <p className={`${UI_TEXT.bodyMuted} py-8 text-center`}>
            {say("No package templates match that search.")}
          </p>
        ) : (
          <ul role="list" className={UI_STACK.md}>
            {filtered.map((template) => {
              const isSelected = template.id === selectedId;
              return (
                <li key={template.id}>
                  <Card
                    aria-pressed={isSelected}
                    variant="md-shadow"
                    onClick={() => form.chooseTemplate(template)}
                    className={cn(
                      "flex flex-row w-full items-start  justify-between px-4 py-4",
                      "outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                      isSelected
                        ? " bg-primary/20! border-primary/20! border-[0.1px]"
                        : "hover:bg-muted/50",
                    )}
                  >
                    <span className="min-w-0 flex flex-col gap-0">
                      <span className="block truncate text-sm font-medium">
                        {template.name}
                      </span>
                      <span className="flex flex-wrap items-center gap-2 mt-2">
                        <Badge
                          variant="outline"
                          className={UI_TEXT.numberMuted}
                        >
                          {template.code}
                        </Badge>
                        <span className={UI_TEXT.meta}>
                          {say(template.category)} · {template.durationLabel}
                        </span>
                      </span>
                      <span className={`${UI_TEXT.meta} mt-4 block`}>
                        {say("Default capacity:")}{" "}{template.defaultCapacity}
                      </span>
                    </span>
                    <span className={`${UI_STACK.sm} shrink-0 items-end`}>
                      <Badge
                        className={cn(
                          "rounded-sm border-none px-2 py-1 text-xs font-normal",
                          template.isOpenForSale
                            ? TONE_CLASS.success
                            : TONE_CLASS.neutral,
                        )}
                      >
                        {say(template.status)}
 </Badge>
                      {!template.isOpenForSale ? (
                        <span className={`${UI_TEXT.micro} tabular-nums`}>
                          {template.completeness}{say("% complete")}
                        </span>
                      ) : null}
                      {isSelected ? (
                        <Check
                          className="size-4 text-primary"
                          aria-label={say("Selected")}
                        />
                      ) : null}
                    </span>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        {problem ? (
          <p role="alert" className={UI_TEXT.error}>
            {problem}
          </p>
        ) : null}
      </div>
    </div>
  );
}
