import { useTranslations } from "next-intl";
import { UI_TEXT } from "@/design-tokens";
import type { DocumentReviewData } from "@/lib/types/dashboard";

import DashboardCard from "./dashboard-card";
import GroupQueue from "./group-queue";
import StatusChart from "./status-chart";

export default function DocumentReview({ data }: { data: DocumentReviewData }) {
  const t = useTranslations("dashboard.documents");
  return (
    <DashboardCard title={t("title")} description={t("description")} href="/documents">
      {data.totalDocuments === 0 ? (
        <p className={UI_TEXT.bodyMuted}>{t("none")}</p>
      ) : (
        <>
          <StatusChart
            rows={[
              { label: t("missing"), count: data.counts.missingDocuments },
              { label: t("awaiting"), count: data.counts.awaitingReview },
              { label: t("rejected"), count: data.counts.rejected },
              { label: t("expiring"), count: data.counts.expiringSoon },
            ]}
          />
          <GroupQueue href="/documents" tab="documents" groups={data.groups} total={data.actionableGroupCount} />
        </>
      )}
    </DashboardCard>
  );
}
