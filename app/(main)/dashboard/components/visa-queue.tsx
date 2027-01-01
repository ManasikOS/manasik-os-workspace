import { UI_TEXT } from "@/design-tokens";
import type { VisaQueueData } from "@/lib/types/dashboard";

import DashboardCard from "./dashboard-card";
import GroupQueue from "./group-queue";
import StatusChart from "./status-chart";

export default function VisaQueue({ data }: { data: VisaQueueData }) {
  return (
    <DashboardCard title="Visa queue" description="Applications by state, as of now" href="/visa">
      {data.totalApplications === 0 ? (
        <p className={UI_TEXT.bodyMuted}>No visa applications for upcoming departures yet.</p>
      ) : (
        <>
          <StatusChart
            rows={[
              { label: "Ready to submit", count: data.counts.readyToSubmit },
              { label: "Awaiting decision", count: data.counts.submittedPending },
              { label: "Needs rework", count: data.counts.visaIssues },
              { label: "Issued", count: data.counts.issued },
            ]}
          />
          <GroupQueue href="/visa" tab="documents" groups={data.groups} total={data.actionableGroupCount} />
        </>
      )}
    </DashboardCard>
  );
}
