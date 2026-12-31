"use client";

import { useEffect, useState } from "react";

/**
 * A dialog that is created already open (lazy ones are, on their first open)
 * gets no enter animation and appears abruptly. This holds `open` back until
 * just after mounting, so it opens the same way every time.
 */
export function useEnterTransition(open: boolean | undefined) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMounted(true));
    return () => clearTimeout(timer);
  }, []);
  // Uncontrolled dialogs stay uncontrolled.
  return open === undefined ? undefined : open && mounted;
}
