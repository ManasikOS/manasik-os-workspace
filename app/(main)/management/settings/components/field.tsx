import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
} from "@/components/ui/input-group";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { cloneElement, isValidElement, useId, type AriaAttributes, type ReactNode } from "react";

/** Label + control, same composition as every other module's form fields. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  const labelId = useId();
  const descriptionId = useId();
  const message = error || hint;

  return (
    <div className={`${UI_STACK.field} min-w-0`}>
      <InputGroup>
        <InputGroupAddon align="block-start">
          <InputGroupText id={labelId}>{label}</InputGroupText>
        </InputGroupAddon>
        {isValidElement<AriaAttributes>(children)
          ? cloneElement(children, {
              "aria-labelledby": labelId,
              "aria-describedby": message ? descriptionId : undefined,
              "aria-invalid": error ? true : undefined,
            })
          : children}
      </InputGroup>
      {message && (
        <p id={descriptionId} className={error ? UI_TEXT.error : UI_TEXT.meta}>
          {message}
        </p>
      )}
    </div>
  );
}
