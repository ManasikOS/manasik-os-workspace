import { Info } from "lucide-react";
import { UI_ICON, UI_PANEL } from "@/design-tokens";

/**
 * Inline reason shown next to a read-only field whose enforcement is not
 * available from this application — password policy, 2FA, session
 * device/location. A switch that flips, saves and enforces nothing is a
 * security misrepresentation; this is what replaces it. See D15.
 */
export function UnavailableNote({ reason }: { reason: string }) {
  return (
    <p className={UI_PANEL.note}>
      <Info aria-hidden="true" className={UI_ICON.lead} />
      <span>{reason}</span>
    </p>
  );
}
