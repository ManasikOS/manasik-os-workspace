import { Switch } from "@/components/ui/switch";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { useId } from "react";

/** One `[✓] Label` row from the spec — a Switch plus a label and optional description. */
export function SettingToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();

  return (
    <div className={cn(UI_ROW.split, "min-h-11 py-2.5")}>
      <div className={UI_STACK.xxs}>
        <label htmlFor={id} className={cn(UI_TEXT.bodyStrong, "cursor-pointer")}>
          {label}
        </label>
        {description && (
          <span id={`${id}-description`} className={cn(UI_TEXT.meta, "leading-relaxed")}>
            {description}
          </span>
        )}
      </div>
      <Switch
        id={id}
        aria-describedby={description ? `${id}-description` : undefined}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </div>
  );
}

/** Toggle rows separated by hairlines. */
export function SettingToggleList({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-border/20">{children}</div>;
}
