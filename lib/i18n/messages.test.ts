import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { directionOf, toLocale } from "./config";

function keys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

describe("messages", () => {
  it("has the same keys in English and Arabic", () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });

  // useAuthMessage matches on the English sentence, so a reworded error would silently stay English.
  it("lists auth messages exactly as the code returns them", () => {
    const source = ["app/(auth)/actions.ts", "lib/validations/auth.ts"]
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    const missing = Object.values(en.authMessages).filter((text) => !source.includes(`"${text}"`));
    expect(missing).toEqual([]);
  });
});

describe("locale", () => {
  it("falls back to English for an unknown cookie value", () => {
    expect(toLocale("fr")).toBe("en");
    expect(toLocale(undefined)).toBe("en");
    expect(directionOf(toLocale("ar"))).toBe("rtl");
  });
});
