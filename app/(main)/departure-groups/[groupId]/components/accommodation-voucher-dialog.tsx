"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { accommodationVoucherSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { setAccommodationVoucherAction } from "../../actions";
import type { DepartureGroupAccommodation } from "../../types";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface AccommodationVoucherDialogProps {
  accommodation: DepartureGroupAccommodation | null;
  departureGroupId: string;
  open: boolean;
  onClose: () => void;
}

/** Attaches a voucher link to an accommodation block ("Upload Voucher"). */
const AccommodationVoucherDialog = ({
  accommodation,
  departureGroupId,
  open,
  onClose,
}: AccommodationVoucherDialogProps) => {
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  const [voucherUrl, setVoucherUrl] = useState(accommodation?.voucherUrl ?? "");
  const [error, setError] = useState<string | null>(null);

  useResetOnOpen(open, accommodation?.id ?? "", () => {
    setVoucherUrl(accommodation?.voucherUrl ?? "");
    setError(null);
  });

  const submit = () => {
    setError(null);

    const payload = {
      id: accommodation?.id ?? "",
      departureGroupId,
      voucherUrl: voucherUrl.trim(),
    };

    const check = accommodationVoucherSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("That link is not valid."));
      return;
    }

    startTransition(async () => {
      const result = await setAccommodationVoucherAction(check.data);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: say("Voucher attached"),
        description: result.hotelName,
      });
      onClose();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle>{say("Upload Voucher")}</DialogTitle>
          <DialogDescription>{accommodation?.hotelName}</DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.card}>
          <InputGroup>
            <InputGroupAddon align="block-start">
              <InputGroupText>
                {say("Voucher URL")}{" "}<span className="text-destructive">*</span>
              </InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              value={voucherUrl}
              onChange={(e) => setVoucherUrl(e.target.value)}
              placeholder="https://…"
              autoFocus
            />
          </InputGroup>
          <p className={UI_TEXT.caption}>
            {say("Paste a link to the voucher document (Drive, email attachment, or supplier portal).")}
          </p>

          {error && (
            <div className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {say("Cancel")}
          </Button>
          <Button disabled={isPending} onClick={submit}>
            {isPending && <Loader2 className="animate-spin" />}
            {say("Save Voucher")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AccommodationVoucherDialog;
