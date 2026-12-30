import FinanceSection from "../finance-section";

export const dynamic = "force-dynamic";

export default async function FinanceBankingPage() {
  return <FinanceSection path="/finance/banking" query={{ view: "reconciliation" }} />;
}
