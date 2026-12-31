import type { ComponentProps } from "react";
import { TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export function SettingsTableCell({
  label,
  className,
  children,
  ...props
}: ComponentProps<typeof TableCell> & { label?: string }) {
  return (
    <TableCell
      role="cell"
      className={cn("block min-w-0 whitespace-normal wrap-anywhere @4xl/settings:table-cell", className)}
      {...props}
    >
      {label && (
        <span aria-hidden="true" className="mb-0.5 block text-xs font-normal text-muted-foreground @4xl/settings:hidden">
          {label}
        </span>
      )}
      {children}
    </TableCell>
  );
}
