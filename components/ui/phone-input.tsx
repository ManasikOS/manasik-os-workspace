"use client";

import * as React from "react";

import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { InputGroupInput } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

type PhoneInputProps = React.ComponentProps<"input"> & {
  /** Shows the dialling code in its own box, before the number. Leave out when the value holds the whole number. */
  countryCode?: string;
  /** Makes the code box editable. */
  onCountryCodeChange?: (code: string) => void;
  countryCodeLabel?: string;
  /** The bare `Input` look, for forms that don't use input groups. */
  plain?: boolean;
};

/**
 * A phone number reads left to right in every language: in an RTL page the "+" and
 * the country code would otherwise land on the wrong end, so this is always LTR.
 */
export function PhoneInput({
  countryCode,
  onCountryCodeChange,
  countryCodeLabel = "Country code",
  plain = false,
  className,
  ...props
}: PhoneInputProps) {
  const Control = plain ? Input : InputGroupInput;
  const number = (
    <Control
      type="tel"
      inputMode="tel"
      dir="ltr"
      {...props}
      className={cn("tabular-nums", countryCode !== undefined && "flex-6", className)}
    />
  );

  if (countryCode === undefined) return number;

  return (
    <ButtonGroup className="w-full" dir="ltr">
      <Control
        value={countryCode}
        onChange={onCountryCodeChange && ((event) => onCountryCodeChange(event.target.value))}
        readOnly={!onCountryCodeChange}
        tabIndex={onCountryCodeChange ? undefined : -1}
        disabled={props.disabled}
        aria-label={countryCodeLabel}
        className="flex-1 tabular-nums"
      />
      {number}
    </ButtonGroup>
  );
}
