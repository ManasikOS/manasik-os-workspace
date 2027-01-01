import { useTranslations } from "next-intl";
import { UI_TEXT } from "@/design-tokens";
import type { VisaQueueData } from "@/lib/types/dashboard";

import DashboardCard from "./dashboard-card";
import GroupQueue from "./group-queue";
import StatusChart from "./status-chart";

export default function VisaQueue({ data }: { data: VisaQueueData }) {
  const t = useTranslations("dashboard.visa");
  return (
    <DashboardCard title={t("title")} description={t("description")} href="/visa">
      {data.totalApplications === 0 ? (
        <p className={UI_TEXT.bodyMuted}>{t("none")}</p>
      ) : (
        <>
          <StatusChart
            rows={[
              { label: t("ready"), count: data.counts.readyToSubmit },
              { label: t("awaiting"), count: data.counts.submittedPending },
              { label: t("rework"), count: data.counts.visaIssues },
              { label: t("issued"), count: data.counts.issued },
            ]}
          />
          <GroupQueue href="/visa" tab="documents" groups={data.groups} total={data.actionableGroupCount} />
        </>
      )}
    </DashboardCard>
  );
}
