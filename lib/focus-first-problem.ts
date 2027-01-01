const FOCUSABLE = "input, textarea, select, button, [tabindex]";

/**
 * After a refused submit, brings the first problem into view and puts focus on
 * it, or on the first field inside it.
 */
export function focusFirstProblem(
  root: HTMLElement | null,
  selector = '[aria-invalid="true"], [role="alert"], .text-destructive',
): void {
  // A field that was already invalid shakes again on each refused attempt.
  root?.querySelectorAll<HTMLElement>('[aria-invalid="true"]').forEach((field) => {
    field.style.animation = "none";
    void field.offsetWidth; // reflow, so the browser sees the animation removed
    field.style.animation = "";
  });

  const problem = root?.querySelector<HTMLElement>(selector);
  if (!problem) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  problem.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  const target = problem.matches(FOCUSABLE)
    ? problem
    : problem.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus({ preventScroll: true });
}
