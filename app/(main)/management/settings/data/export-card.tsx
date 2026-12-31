"use client";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { downloadTextFile, timestampedFilename } from "@/lib/csv";
import type { AuditLogRow } from "@/lib/types/settings";

import { auditLogToCsv } from "../csv";
import { SettingsGroup } from "../components/settings-group";

export function ExportCard({ auditLogRows }: { auditLogRows: AuditLogRow[] }) {
  function exportAuditLog() {
    downloadTextFile(timestampedFilename("audit-log"), auditLogToCsv(auditLogRows));
    toast.add({ title: "Audit log exported" });
  }

  return (
    <SettingsGroup title="Export data" description="Download the audit entries loaded in Settings as a CSV.">
      <Button variant="outline" size="sm" className="self-start max-sm:min-h-11" onClick={exportAuditLog}>
        <Download /> Export audit log
      </Button>
    </SettingsGroup>
  );
}
