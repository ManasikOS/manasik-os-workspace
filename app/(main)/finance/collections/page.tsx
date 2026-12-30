import type { FinanceWorkspaceQuery } from "@/lib/finance/workspace-navigation";

import FinanceSection from "../finance-section";

export const dynamic = "force-dynamic";

export default async function FinanceCollectionsPage({ searchParams }: { searchParams: Promise<FinanceWorkspaceQuery> }) {
  const query = await searchParams;
  return <FinanceSection path="/finance/collections" query={{ ...query, view: "receivables" }} />;
}
