const FOCUSABLE = "input, textarea, select, button, [tabindex]";

/**
 * After a refused submit, brings the first problem into view and puts focus on
 * it, or on the first field inside it.
 */
export function focusFirstProblem(
  root: HTMLElement | null,
  selector = '[aria-invalid="true"], [role="alert"], .text-destructive',
): void {
  const problem = root?.querySelector<HTMLElement>(selector);
  if (!problem) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  problem.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  const target = problem.matches(FOCUSABLE)
    ? problem
    : problem.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus({ preventScroll: true });
}
