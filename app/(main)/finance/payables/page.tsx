import FinanceSection from "../finance-section";

export const dynamic = "force-dynamic";

export default async function FinancePayablesPage() {
  return <FinanceSection path="/finance/payables" query={{ view: "payables" }} />;
}
