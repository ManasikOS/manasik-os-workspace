"use client";

import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { CollectionRecord } from "@/lib/types/dashboard";
import { Copy } from "lucide-react";

interface PaymentReminderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: CollectionRecord | null;
}

export default function PaymentReminderDialog({
  open,
  onOpenChange,
  record,
}: PaymentReminderDialogProps) {
  const t = useTranslations("dashboard.reminder");
  if (!record) return null;

  const defaultMessage = `Assalamu Alaikum ${record.pilgrimName}, this is a gentle reminder regarding your pending payment of ${record.amount} for ${record.groupName} (${record.severity === "critical" ? "Overdue" : "Upcoming"}). Please contact us to complete your payment. Jazakallah Khair.`;

  /** Nothing is sent from here: staff paste the draft into the channel they use. */
  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(defaultMessage);
      toast.add({ title: t("copied"), description: t("notSent") });
      onOpenChange(false);
    } catch {
      toast.add({ title: t("copyFailed"), description: t("copyByHand") });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            {t("title")}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t.rich("intro", {
              name: () => <span className="font-semibold text-foreground">{record.pilgrimName}</span>,
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-2">
          <div className="p-3 rounded-lg bg-muted/40 border border-border text-xs flex flex-col gap-1">
            <div className="flex justify-between text-muted-foreground">
              <span>
                {t("pilgrim")}{" "}
                <strong className="text-foreground">
                  {record.pilgrimName}
                </strong>
              </span>
              <span>
                {t("phone")}{" "}
                <strong className="text-foreground tabular-nums">
                  {record.phone}
                </strong>
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground mt-1">
              <span>
                {t("amount")}{" "}
                <strong className="text-foreground tabular-nums">
                  {record.amount}
                </strong>
              </span>
              <span className="text-destructive font-semibold">
                {record.statusLabel}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-foreground">
              {t("draft")}
            </label>
            <textarea
              readOnly
              rows={4}
              value={defaultMessage}
              dir="ltr"
              className="w-full text-xs p-2.5 rounded-lg border border-border bg-muted/30 focus:outline-none text-foreground font-sans resize-none"
            />
          </div>
        </div>

        <div>
          <Button
            type="button"
            variant="bg_primary_gradient"
            size="sm"
            onClick={copyMessage}
            className="text-xs font-semibold gap-1.5"
          >
            <Copy className="size-3.5" />
            {t("copy")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
