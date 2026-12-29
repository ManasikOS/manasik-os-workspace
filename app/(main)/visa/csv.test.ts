import { describe, expect, it } from "vitest";

import { visaApplicationsToManifestCsv } from "./csv";
import type { VisaListItem } from "./types";

describe("visa CSV export", () => {
  it("does not let a pilgrim's name run as a spreadsheet formula", () => {
    const item = { fullName: '=HYPERLINK("http://x","y")', visaStatus: "ISSUED" } as unknown as VisaListItem;
    const csv = visaApplicationsToManifestCsv([item]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
  });
});
