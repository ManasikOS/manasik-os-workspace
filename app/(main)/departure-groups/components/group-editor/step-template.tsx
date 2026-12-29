"use client";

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
      <div className="flex min-w-0 flex-col gap-4">
        {templates.length > 0 ? (
          <SearchInput
            value={form.templateSearch}
            onChange={form.setTemplateSearch}
            placeholder="Search package templates by name, code, type, or season..."
          />
        ) : null}

        {role === "ADMIN" && hasDrafts ? (
          <div className="flex items-center justify-between gap-4 rounded-md border border-border/50 bg-muted/30 px-4 py-2">
            <div>
              <p className="text-sm font-medium">Include drafts</p>
              <p className="text-xs text-muted-foreground">
                Admin-only. A group started from a Draft template can never
                itself be put on sale.
              </p>
            </div>
            <Switch
              checked={includeDrafts}
              onCheckedChange={form.setIncludeDrafts}
              aria-label="Include draft packages"
            />
          </div>
        ) : null}

        {templates.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-muted-foreground">
              No packages yet. Create a package first, then start a departure
              group from it.
            </p>
            <Button type="button" onClick={() => router.push("/packages/new")}>
              Create package
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No package templates match that search.
          </p>
        ) : (
          <ul role="list" className="flex flex-col gap-3">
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
                          className="text-xs tabular-nums text-muted-foreground"
                        >
                          {template.code}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {template.category} · {template.durationLabel}
                        </span>
                      </span>
                      <span className="mt-4 block text-xs text-muted-foreground">
                        Default capacity: {template.defaultCapacity}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-2">
                      <Badge
                        className={cn(
                          "rounded-sm border-none px-2 py-1 text-xs font-normal",
                          template.isOpenForSale
                            ? TONE_CLASS.success
                            : TONE_CLASS.neutral,
                        )}
                      >
                        {template.status}
                      </Badge>
                      {!template.isOpenForSale ? (
                        <span className="text-[10px] tabular-nums text-muted-foreground">
                          {template.completeness}% complete
                        </span>
                      ) : null}
                      {isSelected ? (
                        <Check
                          className="size-4 text-primary"
                          aria-label="Selected"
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
          <p role="alert" className="text-xs text-destructive">
            {problem}
          </p>
        ) : null}
      </div>
    </div>
  );
}
