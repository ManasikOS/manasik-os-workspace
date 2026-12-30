import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Shape guards for migration 20270228090000. The behavioural proof lives in supabase/tests/database/packages_database_flaws.test.sql and needs a database.
 */
const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270228090000_packages_database_flaws.sql"), "utf8")
  .replace(/\r\n/g, "\n")
  .replace(/^\s*--.*$/gm, "");

const functionBody = (name: string) => {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  return sql.slice(start, sql.indexOf("\n$$;", start));
};

describe("packages database flaws migration", () => {
  it("stops signed-in users replacing the agency settings row", () => {
    expect(sql).toMatch(/revoke insert, delete, truncate on public\.agency_settings from anon, authenticated/);
  });

  it("checks for an archived package after the row is written, so upserts of existing groups still work", () => {
    expect(sql).toMatch(/after insert on public\.departure_groups/);
    expect(sql).not.toMatch(/before insert/);
    expect(functionBody("archive_package")).toMatch(/agency_id = v_agency for update/);
  });

  it("wraps every role and capability check in the policies in a subquery", () => {
    const policies = sql.match(/alter policy [\s\S]*?;\n/g) ?? [];
    expect(policies).toHaveLength(6);
    for (const policy of policies) {
      expect(policy.replace(/\(select (public\.\w+|auth\.uid)\(/g, "")).not.toMatch(/staff_role_in|has_package_capability|auth\.uid|current_agency_id/);
    }
  });

  it("locks the package before the request in decide", () => {
    const body = functionBody("decide_package_change");
    expect(body.indexOf("from public.packages")).toBeLessThan(body.indexOf("from public.package_change_requests where id = p_request_id and agency_id = v_agency for update"));
  });

  it("keeps the usage view security invoker and adds size limits without scanning existing rows", () => {
    expect(sql).toMatch(/view public\.package_usage\nwith \(security_invoker = true\)/);
    expect(sql.match(/\) not valid;/g)).toHaveLength(2);
  });
});
