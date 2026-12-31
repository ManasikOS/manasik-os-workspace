import type React from "react";

/**
 * Click handler for a list row that wraps a `<details>`: a click anywhere on
 * the row opens or closes it, not just a click on the summary. Controls and the
 * open drawer (marked `data-drawer`) keep their own clicks.
 */
export function toggleRowDetails(event: React.MouseEvent<HTMLElement>): void {
  const target = event.target as Element;
  // A row's menu is portalled, but its clicks still bubble to here.
  if (!event.currentTarget.contains(target)) return;
  if (target.closest("button, a, summary, [data-drawer]")) return;
  const details = event.currentTarget.querySelector("details");
  if (details) details.open = !details.open;
}
