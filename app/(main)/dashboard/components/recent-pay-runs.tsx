import { PayRunsTable } from "@/app/(main)/payroll/components/pay-runs-table";
import type { PayRun } from "@/lib/data/payroll/payroll";

import DashboardCard from "./dashboard-card";

export default function RecentPayRuns({ runs }: { runs: PayRun[] }) {
  return (
    <DashboardCard title="Pay runs" description="HR prepares, Finance pays" href="/payroll">
      <PayRunsTable runs={runs} />
    </DashboardCard>
  );
}
