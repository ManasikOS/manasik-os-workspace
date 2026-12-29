import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { currentJourneyStatuses } from "@/lib/data/portals/portal-access-repository";

describe("currentJourneyStatuses", () => {
  it("prefers the newest journey still under way, else the newest one", () => {
    const statuses = currentJourneyStatuses([
      { pilgrim_id: "a", journey_status: "CANCELLED" },
      { pilgrim_id: "a", journey_status: "VISA_PROCESSING" },
      { pilgrim_id: "a", journey_status: "PENDING_DETAILS" },
      { pilgrim_id: "b", journey_status: "COMPLETED" },
      { pilgrim_id: "b", journey_status: "CANCELLED" },
    ]);
    expect(statuses.get("a")).toBe("VISA_PROCESSING");
    expect(statuses.get("b")).toBe("COMPLETED");
  });
});
