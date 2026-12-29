/** Which of a campaign's channels each spend entry belongs to. Pure, so the rule is unit tested without a database. */

export interface ChannelSpendEntry {
  amount: number;
  note: string | null;
  source: string;
  external_id: string | null;
}

interface SpendChannel {
  id: string;
  channel: string;
  external_platform: string | null;
  external_campaign_id: string | null;
}

/**
 * Spend per channel row id. A synced entry belongs to the channel linked to the same ad-platform campaign; an entry typed
 * in by hand belongs to a channel only when its note starts with "[CHANNEL]". Anything else is left out of every channel's
 * total rather than guessed at. Each entry is counted once, on the first channel that matches.
 */
export function attributeSpendToChannels(channels: SpendChannel[], entries: ChannelSpendEntry[]): Map<string, number> {
  const spend = new Map<string, number>();
  for (const entry of entries) {
    const noteChannel = entry.note?.match(/^\[(\w+)\]/)?.[1];
    const target =
      (entry.external_id &&
        channels.find((c) => c.external_platform === entry.source && c.external_campaign_id === entry.external_id)) ||
      channels.find((c) => c.channel === noteChannel);
    if (target) spend.set(target.id, (spend.get(target.id) ?? 0) + Number(entry.amount));
  }
  return spend;
}
