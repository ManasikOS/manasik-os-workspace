"use client";

/**
 * Meta Ads connect card — a real OAuth redirect (unlike WhatsApp's
 * Embedded-Signup popup, standard ad-platform OAuth just redirects the
 * whole page to the provider and back). The "Connect" link points at
 * `/api/oauth/meta-ads/start`, a Route Handler that sets a CSRF state
 * cookie and 302s to Meta — see that route's doc comment. This card never
 * talks to Meta directly; it only renders stored connection state and
 * calls `disconnectMetaAdsAction` on disconnect.
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { ToneBadge } from "@/components/ui/tone-badge";
import type { Tone } from "@/lib/ui/tone";

import { disconnectMetaAdsAction } from "./ads-actions";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const STATUS_TONE: Record<string, Tone> = {
  NOT_CONNECTED: "neutral",
  CONNECTED: "success",
  ERROR: "danger",
  DISCONNECTED: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  NOT_CONNECTED: "Not connected",
  CONNECTED: "Connected",
  ERROR: "Error",
  DISCONNECTED: "Disconnected",
};

export function MetaAdsConnectCard({
  status,
  adAccountName,
  adAccountId,
  tokenExpiresAt,
  lastSyncedAt,
  lastError,
  configured,
  canEdit,
}: {
  status: "NOT_CONNECTED" | "CONNECTED" | "ERROR" | "DISCONNECTED";
  adAccountName: string | null;
  adAccountId: string | null;
  tokenExpiresAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  /** False when META_ADS_APP_ID isn't set on this deployment — the button explains why instead of failing silently. */
  configured: boolean;
  canEdit: boolean;
}) {
  const [disconnecting, setDisconnecting] = useState(false);

  const disconnect = async () => {
    setDisconnecting(true);
    const result = await disconnectMetaAdsAction();
    setDisconnecting(false);
    if (!result.ok) {
      toast.add({ title: "Could not disconnect", description: result.error });
      return;
    }
    toast.add({ title: "Meta Ads disconnected" });
  };

  return (
    <Card className="min-w-0 gap-3 p-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-heading text-base font-medium">Meta Ads</h3>
        <ToneBadge tone={STATUS_TONE[status]} label={STATUS_LABEL[status]} />
      </div>

      <div className={`${UI_STACK.xs} ${UI_TEXT.meta} wrap-anywhere`}>
        {adAccountName && <span>Ad account: {adAccountName} {adAccountId && `(${adAccountId})`}</span>}
        {tokenExpiresAt && <span>Token expires: {new Date(tokenExpiresAt).toLocaleDateString()}</span>}
        {lastSyncedAt && <span>Last spend sync: {new Date(lastSyncedAt).toLocaleString()}</span>}
        {lastError && <span className={UI_TEXT.error}>{lastError}</span>}
        {!configured && (
          <span>Set META_ADS_APP_ID / META_ADS_APP_SECRET (and get Meta to approve ads_read) to enable this connection.</span>
        )}
      </div>

      {canEdit && (
        <div className={`${UI_ROW.actions} mt-auto`}>
          {status === "CONNECTED" ? (
            <Button variant="secondary" size="sm" onClick={disconnect} disabled={disconnecting}>
              {disconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          ) : configured ? (
            <Button variant="outline" size="sm" render={<a href="/api/oauth/meta-ads/start" />}>
              Connect with Meta
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                toast.add({
                  title: "Meta Ads is not set up on this server yet",
                  description: "Add META_ADS_APP_ID and META_ADS_APP_SECRET in Vercel, from a Meta app with the Marketing API product (separate from your WhatsApp app), then redeploy.",
                })
              }
            >
              Connect with Meta
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
