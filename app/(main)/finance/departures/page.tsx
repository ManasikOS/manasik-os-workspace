import type { FinanceWorkspaceQuery } from "@/lib/finance/workspace-navigation";

import FinanceSection from "../finance-section";

export const dynamic = "force-dynamic";

export default async function FinanceDeparturesPage({ searchParams }: { searchParams: Promise<FinanceWorkspaceQuery> }) {
  const query = await searchParams;
  return <FinanceSection path="/finance/departures" query={{ view: query.view === "departure-pnl" ? "departure-pnl" : "departure-safety" }} />;
}
