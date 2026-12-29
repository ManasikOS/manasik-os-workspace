import { describe, expect, it } from "vitest";

import { whatsappLink as visaLink } from "@/app/(main)/visa/utils";

import { whatsappLink as documentsLink } from "./utils";

describe.each([
  ["documents", documentsLink],
  ["visa", visaLink],
])("%s whatsappLink", (_name, link) => {
  it("keeps a foreign country code and adds 94 only to a local number", () => {
    expect(link("+971 50 123 4567")).toBe("https://wa.me/971501234567");
    expect(link("077 123 4567")).toBe("https://wa.me/94771234567");
    expect(link("+94 77 123 4567", "hi there")).toBe("https://wa.me/94771234567?text=hi%20there");
  });
});
