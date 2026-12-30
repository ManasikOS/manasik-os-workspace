import { notFound, redirect } from "next/navigation";

import {
  FINANCE_PAGE_PATHS,
  financeWorkspaceHref,
  resolveFinanceWorkspaceNavigation,
  type FinanceWorkspaceQuery,
} from "@/lib/finance/workspace-navigation";

import FinanceWorkspace from "./payments/components/finance-workspace";
import { FinanceProvider } from "./payments/finance-store";
import { loadFinanceSnapshot } from "./payments/load-finance-snapshot";

/**
 * One Finance page. A role that cannot open it, or an old `/finance?view=`
 * link that belongs elsewhere, is sent to the page it resolves to.
 */
export default async function FinanceSection({ path, query }: { path: string; query: FinanceWorkspaceQuery }) {
  const loaded = await loadFinanceSnapshot();
  if (!loaded) notFound();

  const navigation = resolveFinanceWorkspaceNavigation(query, loaded.can);
  if (!navigation) notFound();
  if (FINANCE_PAGE_PATHS[navigation.view] !== path) redirect(financeWorkspaceHref(navigation));

  return (
    <FinanceProvider
      snapshot={loaded.snapshot}
      owingBookings={loaded.owingBookings}
      refundableBookings={loaded.refundableBookings}
      currentStaffName={loaded.currentStaffName}
      role={loaded.role}
      can={loaded.can}
    >
      <FinanceWorkspace key={financeWorkspaceHref(navigation)} initialNavigation={navigation} />
    </FinanceProvider>
  );
}
