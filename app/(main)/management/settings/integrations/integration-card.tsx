"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToneBadge } from "@/components/ui/tone-badge";
import { INTEGRATION_LABELS, INTEGRATION_STATUS_LABELS } from "@/lib/data/settings/settings-copy";
import type { IntegrationConnectionRow } from "@/lib/types/settings";
import type { Tone } from "@/lib/ui/tone";

import { ConnectIntegrationSheet } from "./connect-integration-sheet";

const STATUS_TONE: Record<string, Tone> = {
  NOT_CONNECTED: "neutral",
  CONNECTED: "success",
  MANUAL_WORKFLOW: "info",
  ERROR: "danger",
  DISCONNECTED: "neutral",
};

export function IntegrationCard({
  integration,
  canEdit,
}: {
  integration: IntegrationConnectionRow;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Card className="min-w-0 gap-3 p-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-medium">{INTEGRATION_LABELS[integration.provider]}</h3>
        <ToneBadge tone={STATUS_TONE[integration.status]} label={INTEGRATION_STATUS_LABELS[integration.status]} />
      </div>

      <div className="flex flex-col gap-1 wrap-anywhere text-xs text-muted-foreground">
        {integration.connected_account && <span>Connected account: {integration.connected_account}</span>}
        {integration.last_sync_at && (
          <span>Last sync: {formatDistanceToNow(new Date(integration.last_sync_at), { addSuffix: true })}</span>
        )}
        {integration.scopes.length > 0 && <span>Permission scope: {integration.scopes.join(", ")}</span>}
        {integration.notes && <span className="line-clamp-2">Notes: {integration.notes}</span>}
      </div>

      {canEdit && (
        <div className="flex gap-2">
          {integration.status === "CONNECTED" ? (
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
              Configure
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              {integration.status === "MANUAL_WORKFLOW" ? "Configure Notes" : "Connect"}
            </Button>
          )}
        </div>
      )}

      {canEdit && (
        <ConnectIntegrationSheet
          integration={open ? integration : null}
          open={open}
          onClose={() => setOpen(false)}
          onSaved={() => router.refresh()}
        />
      )}
    </Card>
  );
}
