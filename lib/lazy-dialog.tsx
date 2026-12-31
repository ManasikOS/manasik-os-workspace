"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * `next/dynamic` for dialogs and sheets. A lazy component suspends on its first
 * render even when its code is already here, and React then holds the reveal
 * back for about 300ms, so the first open felt stuck. This one never suspends:
 * the code is fetched when the browser is idle and then rendered directly.
 *
 * Call it at module level. `preload: false` leaves a heavy dialog to load when
 * it is first opened.
 */
export function lazyDialog<Props extends object>(
  loader: () => Promise<{ default: ComponentType<Props> }>,
  { preload = true }: { preload?: boolean } = {},
) {
  let loaded: ComponentType<Props> | null = null;
  let pending: Promise<ComponentType<Props>> | null = null;

  const load = () =>
    (pending ??= loader().then(
      (module) => (loaded = module.default),
      (error) => {
        pending = null; // so the next attempt asks again
        throw error;
      },
    ));

  if (preload && typeof window !== "undefined") {
    // A failed preload is harmless: opening the dialog asks for the code again.
    const warm = () => void load().catch(() => {});
    // Safari has no requestIdleCallback.
    if ("requestIdleCallback" in window) window.requestIdleCallback(warm);
    else setTimeout(warm, 1500);
  }

  return function LazyDialog(props: Props) {
    const [Dialog, setDialog] = useState(() => loaded);

    useEffect(() => {
      if (Dialog) return;
      load().then(
        (component) => setDialog(() => component),
        // Thrown while rendering, so the error boundary sees it.
        (error) =>
          setDialog(() => {
            throw error;
          }),
      );
    }, [Dialog]);

    return Dialog ? <Dialog {...props} /> : null;
  };
}
