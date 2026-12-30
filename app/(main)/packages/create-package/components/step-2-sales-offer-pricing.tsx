"use client";

import React from "react";
import { Plus } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import { CurrencyInput } from "@/components/ui/currency-input";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import {
  PackageFormData,
  PaymentMilestone,
  DEFAULT_PAYMENT_MILESTONES,
} from "../types";
import { ButtonGroup } from "@/components/ui/button-group";
import type { PackageFieldErrors } from "../schemas";
import {
  confirmReplace,
  Field,
  FieldLabel,
  parseCount,
  RowActions,
  SelectField,
  TextAreaField,
  TextField,
  useListEditor,
} from "./shared";

const AMOUNT_TYPES = ["Fixed Amount", "Percentage", "Remaining Balance"] as const;
const DUE_RULES = ["On Booking", "Fixed Date", "Days Before Departure"] as const;

interface StepSalesOfferPricingProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

export const StepSalesOfferPricing: React.FC<StepSalesOfferPricingProps> = ({
  formData,
  setFormData,
  fieldErrors = null,
}) => {
  const updateField = <K extends keyof PackageFormData>(
    field: K,
    value: PackageFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const milestones = useListEditor("paymentMilestones", setFormData);
  const updateMilestone = milestones.update;

  const addMilestone = () =>
    milestones.add({
      id: `pm-${crypto.randomUUID()}`,
      label: `Milestone ${formData.paymentMilestones.length + 1}`,
      amountType: "Fixed Amount",
      amount: 50000,
      dueRule: "Days Before Departure",
      daysBeforeDeparture: 30,
      refundable: false,
      notes: "",
    } satisfies PaymentMilestone);

  const applyPreset = (type: "Umrah" | "Hajj") => {
    const preset = DEFAULT_PAYMENT_MILESTONES[type];
    if (confirmReplace(formData.paymentMilestones, preset, "payment milestones")) {
      updateField("paymentMilestones", preset);
    }
  };

  const milestoneCount = formData.paymentMilestones.length;
  const milestoneListError = fieldErrors?.paymentMilestones?.[0];
  const cancellationError = fieldErrors?.cancellationPolicy?.[0];

  return (
    <div className="flex flex-col gap-5">
      {/* GROUP 1: payment schedule (milestone builder) */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Payment schedule</CardTitle>
          <CardDescription>
            The milestones a customer pays through, in order. Start from a
            preset or build your own.
          </CardDescription>
          <CardAction className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline_without_border"
              size="sm"
              onClick={() => applyPreset("Umrah")}
            >
              Umrah Preset
            </Button>
            <Button
              type="button"
              variant="outline_without_border"
              size="sm"
              onClick={() => applyPreset("Hajj")}
            >
              Hajj Preset
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {formData.paymentMilestones.map((m, idx) => (
            <Card variant="md-shadow" key={m.id} className="gap-4 p-4">
              <CardHeader>
                <CardTitle className="text-sm">
                  {m.label || `Milestone ${idx + 1}`}
                </CardTitle>
                <CardDescription className="text-xs">
                  Milestone {idx + 1} of {milestoneCount}
                </CardDescription>
                <CardAction className="flex items-center gap-0.5">
                  <RowActions
                    noun="milestone"
                    number={idx + 1}
                    index={idx}
                    count={milestoneCount}
                    onMove={milestones.move}
                    onRemove={milestones.remove}
                    keepOne
                  />
                </CardAction>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-4">
                  <TextField
                    label="Milestone Label"
                    required
                    type="text"
                    maxLength={PACKAGE_LIMITS.title}
                    value={m.label}
                    onChange={(e) =>
                      updateMilestone(idx, { label: e.target.value })
                    }
                    className="text-xs font-medium"
                  />

                  <SelectField
                    label="Amount Type"
                    value={m.amountType}
                    options={AMOUNT_TYPES}
                    // A percentage and a sum of money are not the same number: start the amount again.
                    onSelect={(t) =>
                      t !== m.amountType &&
                      updateMilestone(idx, { amountType: t, amount: "" })
                    }
                    inputClassName="cursor-pointer"
                    itemClassName="cursor-pointer"
                  />

                  {/* Amount Input */}
                  <InputGroup>
                    <FieldLabel label="Amount" />
                    {m.amountType === "Remaining Balance" ? (
                      <InputGroupInput
                        readOnly
                        value="Auto Remaining"
                        className="bg-muted/40 text-xs text-muted-foreground"
                      />
                    ) : m.amountType === "Percentage" ? (
                      <InputGroupInput
                        type="number"
                        min={0}
                        max={100}
                        placeholder="e.g. 50"
                        value={m.amount}
                        onChange={(e) =>
                          updateMilestone(idx, {
                            amount: e.target.value
                              ? Math.min(PACKAGE_LIMITS.maxAmount, Math.max(0, parseFloat(e.target.value)))
                              : "",
                          })
                        }
                        className="text-xs"
                      />
                    ) : (
                      <ButtonGroup className="mt-0 w-full items-center px-3 pt-0">
                        <CurrencyInput
                          placeholder="0"
                          prefix="LKR"
                          value={m.amount}
                          onValueChange={(val) =>
                            updateMilestone(idx, {
                              amount: val === "" ? val : Math.min(PACKAGE_LIMITS.maxAmount, val),
                            })
                          }
                          className="text-xs"
                        />
                      </ButtonGroup>
                    )}
                  </InputGroup>

                  <SelectField
                    label="Due Rule"
                    value={m.dueRule}
                    options={DUE_RULES}
                    onSelect={(r) => updateMilestone(idx, { dueRule: r })}
                    inputClassName="cursor-pointer"
                    itemClassName="cursor-pointer"
                  />
                </div>

                {/* Conditional timing details & refundable */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {m.dueRule === "Fixed Date" && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Fixed Due Date:
                      </span>
                      <InputGroupInput
                        type="date"
                        max="9999-12-31"
                        value={m.dueDate || ""}
                        onChange={(e) =>
                          updateMilestone(idx, { dueDate: e.target.value })
                        }
                        className="h-7 w-40 text-xs"
                      />
                    </div>
                  )}

                  {m.dueRule === "Days Before Departure" && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Days Prior to Departure:
                      </span>
                      <InputGroupInput
                        type="number"
                        min={0}
                        max={PACKAGE_LIMITS.maxCount}
                        placeholder="e.g. 14"
                        value={m.daysBeforeDeparture ?? ""}
                        onChange={(e) =>
                          updateMilestone(idx, {
                            daysBeforeDeparture: parseCount(e.target.value),
                          })
                        }
                        className="h-7 w-24 text-xs"
                      />
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Refundable:
                    </span>
                    <Switch
                      aria-label={`Milestone ${idx + 1} is refundable`}
                      checked={m.refundable}
                      onCheckedChange={(chk) =>
                        updateMilestone(idx, { refundable: chk })
                      }
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {milestoneListError ? (
            <p className="text-xs text-destructive">{milestoneListError}</p>
          ) : null}

          <Button
            type="button"
            variant="outline_without_border"
            onClick={addMilestone}
            className="w-full cursor-pointer gap-2"
            disabled={milestoneCount >= PACKAGE_LIMITS.paymentMilestones}
          >
            <Plus className="size-4" /> Add Payment Milestone
          </Button>
        </CardContent>
      </section>

      {/* GROUP 2: customer-facing terms */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Customer-facing terms</CardTitle>
          <CardDescription>
            Policies shown to customers alongside the payment schedule.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field error={cancellationError}>
            <TextAreaField
              label="Cancellation & Refund Policy"
              required
              rows={3}
              value={formData.cancellationPolicy}
              onChange={(e) =>
                updateField("cancellationPolicy", e.target.value)
              }
              placeholder="Detail refund eligibility timeframes..."
            />
          </Field>

          <TextAreaField
            label="Late Payment Policy"
            rows={3}
            value={formData.latePaymentPolicy}
            onChange={(e) => updateField("latePaymentPolicy", e.target.value)}
            placeholder="Specify rules for overdue balances..."
          />

          <TextAreaField
            label="Price Change Disclaimer"
            rows={3}
            value={formData.priceChangeDisclaimer}
            onChange={(e) =>
              updateField("priceChangeDisclaimer", e.target.value)
            }
            placeholder="State terms regarding flight or tax increases..."
          />
        </CardContent>
      </section>
    </div>
  );
};

export default StepSalesOfferPricing;
