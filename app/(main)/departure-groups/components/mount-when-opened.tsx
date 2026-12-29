"use client";

import { useState, type ReactNode } from "react";

/**
 * Holds back a dialog or sheet until it is first opened, then keeps it mounted so it can animate
 * closed. Wrap a `next/dynamic` component in it so its code is only downloaded when needed.
 */
export default function MountWhenOpened({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened || open ? <>{children}</> : null;
}
