import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
} from "@/components/ui/input-group";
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
    <div className="flex min-w-0 flex-col gap-1.5">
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
        <p id={descriptionId} className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {message}
        </p>
      )}
    </div>
  );
}
