"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectMenu } from "@/app/(main)/departure-groups/components/add-booking-sheet";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import React, { useState } from "react";

import type {
  DepartureGroupManifestRow,
  ServiceAddon,
} from "../../../../types";
import {
  DeviationCommonFields,
  DeviationFormFooter,
  deviationConsequence,
  deviationFieldsCls,
  deviationGrid2Cls,
  useDeviationCommonFields,
  useDeviationSubmit,
} from "./common";
import { UI_DIALOG, UI_TEXT } from "@/design-tokens";

interface ServiceAddonDialogProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  addons: ServiceAddon[];
  open: boolean;
  onClose: () => void;
  /** Render only the fields + footer, without an own Dialog wrapper, for use inside a master dialog. */
  embedded?: boolean;
}

const ServiceAddonDialog = ({
  row,
  departureGroupId,
  addons,
  open,
  onClose,
  embedded = false,
}: ServiceAddonDialogProps) => {
  const say = useDataLabel();
  const [addonId, setAddonId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");

  const firstAddon = addons[0] ?? null;
  const common = useDeviationCommonFields({
    blocksDeparture: false,
    addCharge: true,
    chargeLabel: firstAddon?.name,
    chargeAmount:
      firstAddon?.defaultAmount != null
        ? String(firstAddon.defaultAmount)
        : undefined,
    addonId: firstAddon?.id,
  });

  useResetOnOpen(open, row?.id ?? "", () => {
    setAddonId(firstAddon?.id ?? "");
    setQuantity("1");
    setNote("");
    common.reset();
  });

  const selectAddon = (id: string) => {
    setAddonId(id);
    common.setAddonId(id);
    const addon = addons.find((a) => a.id === id);
    if (addon?.defaultAmount != null) {
      common.setChargeAmount(String(addon.defaultAmount));
      common.setChargeLabel(addon.name);
    }
  };

  const detail = {
    kind: "SERVICE_ADDON" as const,
    addonId: addonId || null,
    ...(addonId
      ? { addonCode: addons.find((a) => a.id === addonId)?.code }
      : {}),
    quantity: Number(quantity) || 1,
    ...(note ? { note } : {}),
  };

  const autoSummary = `Service add-on${detail.addonCode ? `: ${detail.addonCode}` : ""}${
    detail.note ? ` — ${detail.note}` : ""
  } (×${detail.quantity})`;

  const { submit, isPending } = useDeviationSubmit({
    pilgrim: row,
    departureGroupId,
    deviationType: "SERVICE_ADDON",
    suggestedChargeType: "ADDON",
    onClose,
  });

  if (!row) return null;

  const body = (
    <>
      <div className={deviationFieldsCls}>
        {addons.length > 0 ? (
          <SelectMenu
            label="Add-on"
            value={addonId}
            onChange={selectAddon}
            options={addons.map((a) => ({
              value: a.id,
              label:
                a.defaultAmount != null
                  ? `${a.name} (${a.defaultAmount} LKR)`
                  : a.name,
            }))}
          />
        ) : (
          <p className={UI_TEXT.meta}>
            {say("No add-ons configured. Type a description below.")}
          </p>
        )}
        <div className={deviationGrid2Cls}>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("Quantity")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              type="number"
              min={1}
              className="tabular-nums"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("Note (optional)")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              placeholder={say("e.g. Aisle wheelchair")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </InputGroup>
        </div>

        <DeviationCommonFields
          common={common}
          autoSummary={autoSummary}
          chargeQuantity={detail.quantity}
          chargeQuantityLabel="units"
        />
      </div>

      <DeviationFormFooter
        embedded={embedded}
        onClose={onClose}
        onSubmit={() => submit(detail, common, autoSummary, detail.quantity)}
        disabled={isPending}
        isPending={isPending}
        consequence={deviationConsequence(row, common, autoSummary, detail.quantity)}
      />
    </>
  );

  if (embedded) return body;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrolling}>
        <DialogHeader className="shrink-0">
          <DialogTitle>{say("Service Add-on")}</DialogTitle>
          <DialogDescription>{row.fullName}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
};

export default ServiceAddonDialog;
