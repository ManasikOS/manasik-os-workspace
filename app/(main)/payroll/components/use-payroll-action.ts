"use client";

import { useTransition } from "react";

import { toast } from "@/components/ui/toast";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";

import type { PayrollResult } from "../actions";

/** Runs a payroll action, reports the outcome and reloads the page data. */
export function usePayrollAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function perform(action: () => Promise<PayrollResult>, done: string, after?: (id?: string) => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.add({ title: result.error, type: "error" });
        return;
      }
      toast.add({ title: done, type: "success" });
      after?.(result.id);
      router.refresh();
    });
  }

  return { pending, perform };
}
