import React from "react";

import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** The module table frame used across Finance and Payroll. */
export function PayrollTable({ columns, children }: { columns: string[]; children: React.ReactNode }) {
  return (
    <div className="rounded-md bg-card/60 dark:bg-gray-950/10 border border-muted/50 backdrop-blur-lg shadow-lg overflow-hidden">
      <div className="overflow-x-auto no-scrollbar">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent border-none!">
              {columns.map((label, i) => (
                <TableHead
                  key={label || i}
                  className={cn("h-11 px-4 text-xs font-medium text-muted-foreground whitespace-nowrap")}
                >
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/20">{children}</TableBody>
        </Table>
      </div>
    </div>
  );
}
