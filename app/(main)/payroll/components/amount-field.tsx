import { ButtonGroup } from "@/components/ui/button-group";
import { CurrencyInput } from "@/components/ui/currency-input";
import { InputGroup, InputGroupAddon, InputGroupText } from "@/components/ui/input-group";

/** An amount in the agency's currency. */
export function AmountField({
  label,
  currency,
  value,
  onChange,
}: {
  label: string;
  currency: string;
  value: number | "";
  onChange: (next: number | "") => void;
}) {
  return (
    <InputGroup>
      <InputGroupAddon align="block-start">
        <InputGroupText>{label}</InputGroupText>
      </InputGroupAddon>
      <ButtonGroup className="w-full px-2.5 tabular-nums">
        <InputGroupText>{currency}</InputGroupText>
        <CurrencyInput aria-label={label} value={value} onValueChange={onChange} />
      </ButtonGroup>
    </InputGroup>
  );
}
