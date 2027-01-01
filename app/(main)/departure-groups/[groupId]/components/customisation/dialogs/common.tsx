"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import React, { useContext, useState, useTransition } from "react";

import { requestPilgrimCustomisationAction } from "../../../../actions";
import type {
  ChargeType,
  DepartureGroupManifestRow,
  DeviationDetail,
  DeviationType,
} from "../../../../types";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { CurrencyInput } from "@/components/ui/currency-input";
import { ButtonGroup } from "@/components/ui/button-group";
import { CURRENT_CURRENCY } from "@/lib/data/suppliers/suppliers-copy";
import { UI_GRID, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import CommitConsequence from "./commit-consequence";
import { ImpactContext, ImpactPanel } from "./impact-rail";

/**
 * The scrollable field column of an embedded deviation form. `flex-1 min-h-0`
 * is what keeps the footer pinned and visible: without it the column grows past
 * the master dialog's fixed-height content area and pushes the actions out of
 * the clipped region.
 */
export const deviationFieldsCls =
  `${UI_STACK.card} custom-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-5 *:shrink-0 *:grow-0`;

/** Full-bleed, non-scrolling action bar for a form embedded in the sheet. */
export const embeddedFooterCls =
  "-mx-5 mb-0 rounded-none border-t border-border/40 px-5 py-4";

/** Two-column grid that collapses to one column on narrow viewports. */
export const deviationGrid2Cls = cn(UI_GRID.form, "grid-cols-1 sm:grid-cols-2");

/** Three-column grid that collapses to one column on narrow viewports. */
export const deviationGrid3Cls = cn(
  UI_GRID.form,
  "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
);

type Consequence = { who: string; what: string; money: string };

/**
 * What submitting a deviation form does. Every one is a request: nothing on the
 * booking, the charge included, changes until somebody approves it.
 */
export function deviationConsequence(
  pilgrim: DepartureGroupManifestRow,
  common: DeviationCommonFields,
  autoSummary: string,
  chargeQuantity = 1,
): Consequence {
  const charge = pairedChargeTotal(common, chargeQuantity);
  return {
    who: `${pilgrim.fullName} only`,
    what: common.summary.trim() || autoSummary,
    money: charge
      ? `Requests ${CURRENT_CURRENCY} ${charge.toLocaleString("en-US")} more. Nothing changes until approved.`
      : "No money change. Takes effect when approved.",
  };
}

/** Zero unless the form has both a label and an amount, as on submit. */
function pairedChargeTotal(
  common: DeviationCommonFields,
  chargeQuantity: number,
): number {
  return common.addCharge && common.chargeLabel.trim() && common.chargeAmount
    ? Math.abs(Number(common.chargeAmount)) * Math.max(chargeQuantity, 1)
    : 0;
}

/**
 * The actionable footer every deviation form ends with. `DialogFooter` bleeds
 * into a standalone dialog's padding (--dialog-pad), so embedded copies neutralise
 * those negative margins and draw their own separator instead.
 */
export function DeviationFormFooter({
  embedded,
  onClose,
  onSubmit,
  disabled,
  isPending,
  submitLabel = "Create customisation",
  consequence,
}: {
  embedded?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  disabled?: boolean;
  isPending?: boolean;
  submitLabel?: string;
  consequence?: Consequence;
}) {
  const say = useDataLabel();
  const cancel = useContext(ImpactContext)?.cancel ?? onClose;
  return (
    <DialogFooter
      className={cn(
        "shrink-0",
        embedded && embeddedFooterCls,
      )}
    >
      {consequence && (
        // `order-last` puts it above the buttons when the footer stacks.
        <CommitConsequence
          {...consequence}
          className="order-last sm:order-first sm:mr-auto sm:self-center"
        />
      )}
      <Button
        variant="ghost"
        onClick={cancel}
        disabled={isPending}
        className="w-full sm:w-auto"
      >
        {say("Cancel")}
      </Button>
      <Button
        disabled={disabled}
        onClick={onSubmit}
        className="w-full sm:w-auto"
      >
        {isPending && <Loader2 className="animate-spin" />}
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}

/**
 * State shared by every deviation dialog: the editable summary, the optional
 * paired charge, whether it blocks departure, and internal notes. Each
 * specific dialog owns its own type-specific fields on top of this.
 */
export function useDeviationCommonFields(defaults: {
  blocksDeparture?: boolean;
  addCharge?: boolean;
  chargeLabel?: string;
  chargeAmount?: string;
  /** Catalogue add-on this charge prices — see `addChargeInStore`'s `addon_id`/`source`. */
  addonId?: string;
}) {
  const [summary, setSummary] = useState("");
  const [blocksDeparture, setBlocksDeparture] = useState(
    defaults.blocksDeparture ?? true,
  );
  const [addCharge, setAddCharge] = useState(defaults.addCharge ?? false);
  const [chargeLabel, setChargeLabel] = useState(defaults.chargeLabel ?? "");
  const [chargeAmount, setChargeAmount] = useState(defaults.chargeAmount ?? "");
  const [chargeReason, setChargeReason] = useState("");
  const [generalNote, setGeneralNote] = useState("");
  const [addonId, setAddonId] = useState(defaults.addonId ?? "");

  const reset = () => {
    setSummary("");
    setBlocksDeparture(defaults.blocksDeparture ?? true);
    setAddCharge(defaults.addCharge ?? false);
    setChargeLabel(defaults.chargeLabel ?? "");
    setChargeAmount(defaults.chargeAmount ?? "");
    setChargeReason("");
    setGeneralNote("");
    setAddonId(defaults.addonId ?? "");
  };

  return {
    summary,
    setSummary,
    blocksDeparture,
    setBlocksDeparture,
    addCharge,
    setAddCharge,
    chargeLabel,
    setChargeLabel,
    chargeAmount,
    setChargeAmount,
    chargeReason,
    setChargeReason,
    generalNote,
    setGeneralNote,
    addonId,
    setAddonId,
    reset,
  };
}

export type DeviationCommonFields = ReturnType<typeof useDeviationCommonFields>;

/** The summary preview, optional charge block, blocks-departure toggle and notes. */
export function DeviationCommonFields({
  common,
  autoSummary,
  chargeQuantity = 1,
  chargeQuantityLabel,
  notesLead,
}: {
  common: DeviationCommonFields;
  autoSummary: string;
  /**
   * How many units the paired charge actually bills for — e.g. nights for
   * `EXTRA_NIGHTS`, pax for a per-person add-on. The amount field is always
   * a per-unit rate; this is what turns it into a total. Defaults to 1 for
   * dialogs with no per-unit concept.
   */
  chargeQuantity?: number;
  /** e.g. "nights" or "pax" — shown next to the multiplier when quantity > 1. */
  chargeQuantityLabel?: string;
  /** Type-specific optional notes, grouped with the internal notes. */
  notesLead?: React.ReactNode;
}) {
  const say = useDataLabel();
  const [editingSummary, setEditingSummary] = useState(false);
  const summary = common.summary || autoSummary;
  // Mirrors `useDeviationSubmit`: without both a label and an amount no charge
  // is created, so the impact must not promise one.
  const charge = pairedChargeTotal(common, chargeQuantity);

  return (
    <>
      <ImpactPanel charge={charge} onApproval note={summary} />

      {!editingSummary ? (
        <div className={UI_ROW.split}>
          <p className={UI_TEXT.meta}>
            {summary || say("The summary appears once the change is filled in.")}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={say("Edit summary")}
            onClick={() => setEditingSummary(true)}
          >
            {say("Edit")}
          </Button>
        </div>
      ) : (
        <InputGroup>
          <InputGroupAddon align={"block-start"}>
            <InputGroupText>{say("Summary (auto-generated, editable)")}</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            autoFocus
            aria-label={say("Summary")}
            placeholder={say("Brief description for the manifest")}
            value={summary}
            onChange={(e) => common.setSummary(e.target.value)}
          />
        </InputGroup>
      )}

      <div className={UI_STACK.sm}>
        <label className={`${UI_ROW.default} ${UI_TEXT.body}`}>
          <Checkbox
            checked={common.addCharge}
            onCheckedChange={(v) => common.setAddCharge(v === true)}
          />
          {say("Add a charge for this")}
        </label>
        {common.addCharge && (
          <div className={`${UI_STACK.md} border-l border-border pl-4`}>
            <InputGroupInput
              placeholder={say("Charge label")}
              value={common.chargeLabel}
              onChange={(e) => common.setChargeLabel(e.target.value)}
            />
            <div className={deviationGrid2Cls}>
              <ButtonGroup>
                <InputGroupInput
                  value={CURRENT_CURRENCY}
                  readOnly
                  className="flex-1"
                />

                <CurrencyInput
                  className="flex-5 tabular-nums"
                  placeholder={say("Amount (LKR)")}
                  value={
                    common.chargeAmount === ""
                      ? ""
                      : Number(common.chargeAmount)
                  }
                  onValueChange={(v) => common.setChargeAmount(String(v))}
                />
              </ButtonGroup>

              <InputGroupInput
                placeholder={say("Reason (optional)")}
                value={common.chargeReason}
                onChange={(e) => common.setChargeReason(e.target.value)}
              />
            </div>
            {chargeQuantity > 1 && common.chargeAmount && (
              <p className={`${UI_TEXT.meta} tabular-nums`}>
                × {chargeQuantity}
                {chargeQuantityLabel ? ` ${chargeQuantityLabel}` : ""}{" "}{say("— total")}{" "}
                {CURRENT_CURRENCY}{" "}
                {(
                  Math.abs(Number(common.chargeAmount)) * chargeQuantity
                ).toLocaleString("en-US")}
              </p>
            )}
          </div>
        )}
      </div>

      <label className={`${UI_ROW.default} ${UI_TEXT.meta}`}>
        <Checkbox
          checked={common.blocksDeparture}
          onCheckedChange={(v) => common.setBlocksDeparture(v === true)}
        />
        {say("Must be resolved before the group can depart")}
      </label>

      {notesLead}

      <InputGroupTextarea
        rows={2}
        placeholder={say("Internal notes (optional)")}
        value={common.generalNote}
        onChange={(e) => common.setGeneralNote(e.target.value)}
      />
    </>
  );
}

/**
 * Submits a deviation (plus its optional paired charge) for one pilgrim.
 * Every specific dialog builds its own `detail` object and hands it here.
 */
export function useDeviationSubmit({
  pilgrim,
  departureGroupId,
  deviationType,
  suggestedChargeType,
  onClose,
}: {
  pilgrim: DepartureGroupManifestRow | null;
  departureGroupId: string;
  deviationType: DeviationType;
  suggestedChargeType?: ChargeType;
  onClose: () => void;
}) {
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();

  const submit = (
    detail: DeviationDetail | null,
    common: DeviationCommonFields,
    autoSummary: string,
    /** Units the paired charge bills for — nights, pax, etc. Defaults to 1. */
    chargeQuantity: number = 1,
  ) => {
    if (!pilgrim || !detail) return;

    const finalSummary = common.summary.trim() || autoSummary;
    if (finalSummary.length < 3) {
      toast.add({
        title: say("Summary too short"),
        description: say("Describe the deviation."),
      });
      return;
    }

    const charge =
      common.addCharge && common.chargeLabel.trim() && common.chargeAmount
        ? {
            chargeType: (suggestedChargeType ?? "ADDON") as ChargeType,
            addonId: common.addonId || undefined,
            label: common.chargeLabel.trim(),
            amount:
              (suggestedChargeType ?? "ADDON") === "DISCOUNT"
                ? -Math.abs(Number(common.chargeAmount))
                : Math.abs(Number(common.chargeAmount)),
            quantity: chargeQuantity > 0 ? chargeQuantity : 1,
            requiresApproval: false,
            reason: common.chargeReason || undefined,
          }
        : undefined;

    startTransition(async () => {
      try {
        const result = await requestPilgrimCustomisationAction({
          departureGroupId,
          groupPilgrimId: pilgrim.id,
          deviationType,
          summary: finalSummary,
          detail,
          blocksDeparture: common.blocksDeparture,
          notes: common.generalNote || undefined,
          charge,
        });
        if (!result.ok) {
          toast.add({ title: say("Could not create"), description: result.error });
          return;
        }
        toast.add({
          title: say("Customisation created"),
          description: pilgrim.fullName,
        });
        onClose();
      } catch {
        toast.add({
          title: say("Error"),
          description: say("The change did not reach the server."),
        });
      }
    });
  };

  return { submit, isPending };
}
