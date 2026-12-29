import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { resolveAgencyForPhoneNumberId } = await import("./whatsapp-repository");
const { resolveConnectionByAccountId } = await import("./channel-connection-repository");

function dbWith(status: string) {
  const row: Record<string, unknown> = { agency_id: "agency-a", phone_number_id: "phone-1", provider: "MESSENGER", provider_account_id: "page-1", status };
  return {
    from: () => {
      let found: Record<string, unknown> | null = row;
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          if (found && found[column] !== value) found = null;
          return query;
        },
        neq: (column: string, value: unknown) => {
          if (found && found[column] === value) found = null;
          return query;
        },
        in: (column: string, values: unknown[]) => {
          if (found && !values.includes(found[column])) found = null;
          return query;
        },
        maybeSingle: async () => ({ data: found, error: null }),
      };
      return query;
    },
  } as never;
}

describe("inbound messages on a connection that cannot send", () => {
  it.each(["UNFUNDED", "ERROR", "RESTRICTED", "CONNECTED"])("are still accepted when %s", async (status) => {
    expect(await resolveAgencyForPhoneNumberId(dbWith(status), "phone-1")).not.toBeNull();
    expect(await resolveConnectionByAccountId(dbWith(status), "MESSENGER", "page-1")).not.toBeNull();
  });

  it("are dropped after a deliberate disconnect", async () => {
    expect(await resolveAgencyForPhoneNumberId(dbWith("DISCONNECTED"), "phone-1")).toBeNull();
    expect(await resolveConnectionByAccountId(dbWith("DISCONNECTED"), "MESSENGER", "page-1")).toBeNull();
  });
});
