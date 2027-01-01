"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { createGroupTaskSchema } from "@/lib/validations/departure-groups";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { colomboDayKey, colomboLocalDateTimeToIso } from "@/lib/date";
import { createGroupTaskAction } from "../../actions";
import type {
  DepartureGroupListItem,
  DepartureGroupReadinessItem,
  TaskCategory,
} from "../../types";
import { UI_FEEDBACK, UI_GRID, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface CreateTaskDialogProps {
  group: DepartureGroupListItem;
  /** Requirements this task can be hung off, so the work has a "why". */
  readinessItems: DepartureGroupReadinessItem[];
  open: boolean;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  OPERATIONS: "Operations",
  VISA: "Visa",
  FINANCE: "Finance",
  GUIDE: "Guide",
  MARKETING: "Marketing",
  OTHER: "Other",
};

const CATEGORIES = Object.keys(CATEGORY_LABELS) as TaskCategory[];

const NO_LINK = "__none__";

const fromLocalInputValue = colomboLocalDateTimeToIso;

/** Tomorrow at 17:00 Colombo time, a due date that is plausible rather than empty. */
function defaultDueAt(): string {
  return `${colomboDayKey(new Date(Date.now() + 86_400_000))}T17:00`;
}

/**
 * Creates an ad-hoc task against the group.
 *
 * A task can be linked to a readiness requirement, which is the difference
 * between "someone should chase the hotel" and a chase that is visibly attached
 * to the confirmation the group cannot depart without.
 */
const CreateTaskDialog = ({
  group,
  readinessItems,
  open,
  onClose,
}: CreateTaskDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ownerName, setOwnerName] = useState(
    group.operationsOwnerName ?? group.primaryGuideName ?? "",
  );
  const [dueAt, setDueAt] = useState(defaultDueAt());
  const [category, setCategory] = useState<TaskCategory>("OPERATIONS");
  const [linkedId, setLinkedId] = useState<string>(NO_LINK);
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens, so it has to clear each time. The
  // due date in particular is computed relative to *now*, and a tab left open
  // overnight would otherwise offer yesterday's "tomorrow at 17:00".
  useResetOnOpen(open, group.id, () => {
    setTitle("");
    setDescription("");
    setOwnerName(group.operationsOwnerName ?? group.primaryGuideName ?? "");
    setDueAt(defaultDueAt());
    setCategory("OPERATIONS");
    setLinkedId(NO_LINK);
    setError(null);
  });

  const linkedLabel =
    linkedId === NO_LINK
      ? "Not linked"
      : (readinessItems.find((item) => item.id === linkedId)?.label ??
        "Not linked");

  const submit = () => {
    setError(null);

    const due = fromLocalInputValue(dueAt);
    if (!due) {
      setError(say("Pick a due date and time for this task."));
      return;
    }

    const payload = {
      departureGroupId: group.id,
      title: title.trim(),
      description: description.trim() || null,
      ownerName: ownerName.trim(),
      dueAt: due,
      category,
      linkedReadinessItemId: linkedId === NO_LINK ? null : linkedId,
    };

    const check = createGroupTaskSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("That task is not valid."));
      return;
    }

    startTransition(async () => {
      const result = await createGroupTaskAction(check.data);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: say("Task created"),
        description: td("taskAssigned", { title: result.title, owner: ownerName.trim() }),
      });
      onClose();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl! max-h-[85vh] overflow-y-auto custom-scroll">
        <DialogHeader>
          <DialogTitle>{say("Create Task")}</DialogTitle>
          <DialogDescription>
            {group.groupName} · {group.groupCode}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.card}>
          <InputGroup>
            <InputGroupAddon align="block-start">
              <InputGroupText>
                {say("Task")}{" "}<span className="text-destructive">*</span>
              </InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Chase Makkah hotel confirmation"
              autoFocus
            />
          </InputGroup>

          <InputGroup className="overflow-hidden">
            <InputGroupAddon align="block-start">
              <InputGroupText>{say("Description")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupTextarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={say("What needs doing, and what does done look like?")}
              rows={3}
              className="max-h-28 overflow-y-auto"
            />
          </InputGroup>

          <div className={UI_GRID.form}>
            <InputGroup>
              <InputGroupAddon align="block-start">
                <InputGroupText>
                  {say("Owner")}{" "}<span className="text-destructive">*</span>
                </InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                value={ownerName}
                onChange={(event) => setOwnerName(event.target.value)}
                placeholder={say("Who is doing this?")}
              />
            </InputGroup>

            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>
                {say("Due")}{" "}<span className="text-destructive">*</span>
              </span>
              <Input
                type="datetime-local"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className={UI_GRID.form}>
            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>
                {say("Category")}
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger>
                  <InputGroup>
                    <InputGroupInput
                      readOnly
                      value={say(CATEGORY_LABELS[category])}
                    />
                  </InputGroup>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-44">
                  {CATEGORIES.map((option) => (
                    <DropdownMenuItem selected={category === option}
                      key={option}
                      onClick={() => setCategory(option)}
                    >
                      {say(CATEGORY_LABELS[option])}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>
                {say("Linked requirement")}
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger disabled={readinessItems.length === 0}>
                  <InputGroup>
                    <InputGroupInput
                      readOnly
                      value={
                        readinessItems.length === 0
                          ? "No checklist on this group"
                          : linkedLabel
                      }
                    />
                  </InputGroup>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="min-w-72 max-h-72 overflow-y-auto custom-scroll"
                >
                  <DropdownMenuItem selected={linkedId === NO_LINK} onClick={() => setLinkedId(NO_LINK)}>
                    {say("Not linked")}
                  </DropdownMenuItem>
                  {readinessItems.map((item) => (
                    <DropdownMenuItem selected={linkedId === item.id}
                      key={item.id}
                      onClick={() => setLinkedId(item.id)}
                    >
                      {say(item.label)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {error && (
            <div className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className={UI_ROW.footer}>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {say("Cancel")}
          </Button>
          <Button
            disabled={
              isPending ||
              title.trim().length < 3 ||
              ownerName.trim().length === 0
            }
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {say("Create Task")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CreateTaskDialog;
