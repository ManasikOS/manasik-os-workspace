"use client";

import { useState, useTransition } from "react";

import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

import { setKnowledgeBaseEnabledAction } from "./actions";
import { SettingToggleRow } from "../../settings/components/setting-toggle-row";

export function KnowledgeBaseSwitch({ initiallyEnabled, canManage }: { initiallyEnabled: boolean; canManage: boolean }) {
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const [isPending, startTransition] = useTransition();

  function changeEnabled(next: boolean) {
    const previous = enabled;
    setEnabled(next);
    startTransition(async () => {
      const result = await setKnowledgeBaseEnabledAction(next);
      if (!result.ok) {
        setEnabled(previous);
        toast.add({ title: "That didn't work", description: result.error });
        return;
      }
      toast.add({ title: next ? "The assistant can now use your documents" : "The assistant will ignore your documents" });
    });
  }

  return (
    <Card className="p-4 sm:px-6">
      <SettingToggleRow
        label="Let the assistant answer from these documents"
        description="When this is on, the assistant looks up your policies and guides before answering questions about them. Turn it off to stop all document answers at once."
        checked={enabled}
        disabled={!canManage || isPending}
        onCheckedChange={changeEnabled}
      />
    </Card>
  );
}
