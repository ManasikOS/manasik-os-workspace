import { describe, expect, it } from "vitest";

import { attributeSpendToChannels } from "./campaign-channel-spend";

const channels = [
  { id: "meta", channel: "FACEBOOK", external_platform: "META_ADS", external_campaign_id: "c1" },
  { id: "flyer", channel: "PRINT", external_platform: null, external_campaign_id: null },
];

describe("attributeSpendToChannels", () => {
  it("puts synced spend on the channel linked to that ad campaign", () => {
    const spend = attributeSpendToChannels(channels, [
      { amount: 100, note: null, source: "META_ADS", external_id: "c1" },
      { amount: 50, note: "[PRINT] flyers", source: "MANUAL", external_id: null },
    ]);
    expect(Object.fromEntries(spend)).toEqual({ meta: 100, flyer: 50 });
  });

  it("leaves spend that matches no channel out", () => {
    expect(attributeSpendToChannels(channels, [{ amount: 9, note: null, source: "META_ADS", external_id: "other" }]).size).toBe(0);
  });
});
