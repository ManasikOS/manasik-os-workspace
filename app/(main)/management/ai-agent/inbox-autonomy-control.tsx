"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { AUTONOMY_LEVEL_COPY, autonomyLevelName } from "@/lib/inbox/autonomy/labels";
import type { AutonomyLevel } from "@/lib/inbox/intelligence/contracts";
import { NEVER_AUTONOMOUS } from "@/lib/inbox/risk/never-promise";

import { saveInboxAutonomyLevel } from "./actions";
import { UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsGroup } from "../settings/components/settings-group";

const LEVELS = Object.keys(AUTONOMY_LEVEL_COPY) as AutonomyLevel[];

/**
 * What the assistant may do on its own in the Inbox, in plain words: pick how much it may do, read what that means, and see
 * the things it can never do at any setting. The choice saved here is the single policy for the assistant's own replies.
 */
export function InboxAutonomyControl({ initialLevel, blockers, canEdit }: { initialLevel: AutonomyLevel; blockers: string[]; canEdit: boolean }) {
  const [level, setLevel] = useState<AutonomyLevel>(initialLevel);
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveInboxAutonomyLevel({ level });
      toast.add({ title: result.ok ? "Assistant settings updated" : "Could not update the assistant settings", ...(!result.ok ? { description: result.error } : {}) });
    });
  }

  return (
    <SettingsGroup
      title="What the assistant may do on its own"
      description="Once you save a choice here, it is the only setting that decides what the assistant may send on its own. The older WhatsApp assistant switch no longer overrides it. Your plan, the assistant's track record and a colleague taking over a chat can only reduce what it does, never increase it."
    >
      <div className={UI_STACK.sm}>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>Assistant behaviour</InputGroupText>
          </InputGroupAddon>
          <Select value={level} onValueChange={(value) => value && setLevel(value as AutonomyLevel)} disabled={!canEdit || pending}>
            <SelectTrigger className="w-full" aria-label="Assistant behaviour">
              <SelectValue>{autonomyLevelName(level)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((item) => (
                <SelectItem key={item} value={item} disabled={(item === "L2" || item === "L3") && blockers.length > 0}>
                  {autonomyLevelName(item)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InputGroup>
        <p className={UI_TEXT.meta} role="status">
          {AUTONOMY_LEVEL_COPY[level].description}
        </p>
        {canEdit && (
          <div className={UI_ROW.footer}>
            <Button size="sm" onClick={save} disabled={pending || level === initialLevel}>
              {pending ? "Saving…" : "Save behaviour"}
            </Button>
          </div>
        )}
      </div>

      {blockers.length > 0 && (
        <div className={UI_PANEL.summary}>
          <p className={UI_TEXT.label}>Automatic replies stay locked until:</p>
          <ul className={`${UI_TEXT.meta} mt-1 list-disc pl-5`}>
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={UI_STACK.sm}>
        <div className={UI_STACK.xxs}>
          <h4 className={UI_TEXT.label}>Always human-only, at every setting</h4>
          <p className={UI_TEXT.meta}>The assistant will never do these. A person always does.</p>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {NEVER_AUTONOMOUS.map((item) => (
            <li key={item.id} className={`${UI_ROW.default} items-start ${UI_TEXT.meta}`}>
              <Check className={`${UI_ICON.lead} text-primary`} aria-hidden="true" />
              <span>{item.label.charAt(0).toUpperCase() + item.label.slice(1)}</span>
            </li>
          ))}
        </ul>
      </div>
    </SettingsGroup>
  );
}
