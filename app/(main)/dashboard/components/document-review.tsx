import { UI_TEXT } from "@/design-tokens";
import type { DocumentReviewData } from "@/lib/types/dashboard";

import DashboardCard from "./dashboard-card";
import GroupQueue from "./group-queue";
import StatusChart from "./status-chart";

export default function DocumentReview({ data }: { data: DocumentReviewData }) {
  return (
    <DashboardCard title="Document review" description="Documents needing work" href="/documents">
      {data.totalDocuments === 0 ? (
        <p className={UI_TEXT.bodyMuted}>No documents for upcoming departures yet.</p>
      ) : (
        <>
          <StatusChart
            rows={[
              { label: "Missing", count: data.counts.missingDocuments },
              { label: "Awaiting review", count: data.counts.awaitingReview },
              { label: "Rejected", count: data.counts.rejected },
              { label: "Expiring soon", count: data.counts.expiringSoon },
            ]}
          />
          <GroupQueue href="/documents" tab="documents" groups={data.groups} total={data.actionableGroupCount} />
        </>
      )}
    </DashboardCard>
  );
}
