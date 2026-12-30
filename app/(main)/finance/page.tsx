import type { FinanceWorkspaceQuery } from "@/lib/finance/workspace-navigation";

import FinanceSection from "./finance-section";

export const dynamic = "force-dynamic";

export default async function FinancePage({ searchParams }: { searchParams: Promise<FinanceWorkspaceQuery> }) {
  return <FinanceSection path="/finance" query={await searchParams} />;
}
