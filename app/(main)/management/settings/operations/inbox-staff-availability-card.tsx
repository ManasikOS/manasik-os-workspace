"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import type { StaffAvailabilityRecord } from "@/lib/inbox/routing/availability";

import { SelectDropdown } from "../components/select-dropdown";
import { createInboxStaffAvailabilityAction, removeInboxStaffAvailabilityAction } from "./inbox-routing-actions";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsEmptyState, SettingsGroup } from "../components/settings-group";

const AVAILABILITY_OPTIONS = [
  { value: "SHIFT", label: "Working shift" },
  { value: "LEAVE", label: "Leave / unavailable" },
];

function localTime(iso: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

export function InboxStaffAvailabilityCard({ staff, entries, canEdit }: { staff: Array<{ id: string; name: string }>; entries: StaffAvailabilityRecord[]; canEdit: boolean }) {
  const router = useRouter();
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [kind, setKind] = useState<StaffAvailabilityRecord["kind"]>("SHIFT");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    if (!staffId || !startsAt || !endsAt) {
      toast.add({ title: "Add a staff member and both times", description: "Availability needs a person, a start, and an end." });
      return;
    }
    startTransition(async () => {
      const result = await createInboxStaffAvailabilityAction({ staffId, kind, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() });
      if (!result.ok) {
        toast.add({ title: "Availability was not saved", description: result.error ?? "Try again." });
        return;
      }
      setStartsAt("");
      setEndsAt("");
      toast.add({ title: kind === "SHIFT" ? "Shift added" : "Leave added", description: "Inbox assignment uses this immediately." });
      router.refresh();
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await removeInboxStaffAvailabilityAction(id);
      if (!result.ok) {
        toast.add({ title: "Availability was not removed", description: result.error ?? "Try again." });
        return;
      }
      router.refresh();
    });
  }

  const nameFor = (id: string) => staff.find((person) => person.id === id)?.name ?? "Former staff member";
  return (
    <SettingsGroup title="Inbox staff availability" description="Add a shift before a person can receive conversations. A leave entry overrides an overlapping shift.">
      {canEdit && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          <SelectDropdown
            label="Staff member"
            value={staffId}
            options={staff.map(({ id, name }) => ({ value: id, label: name }))}
            placeholder="Choose staff"
            disabled={pending || staff.length === 0}
            onChange={setStaffId}
          />
          <SelectDropdown
            label="Availability"
            value={kind}
            options={AVAILABILITY_OPTIONS}
            disabled={pending}
            onChange={(value) => setKind(value as StaffAvailabilityRecord["kind"])}
          />
          <InputGroup><InputGroupAddon align="block-start"><InputGroupText>Starts</InputGroupText></InputGroupAddon><InputGroupInput type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} disabled={pending} /></InputGroup>
          <InputGroup><InputGroupAddon align="block-start"><InputGroupText>Ends</InputGroupText></InputGroupAddon><InputGroupInput type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} disabled={pending} /></InputGroup>
        </div>
      )}
      {canEdit && <div className={UI_ROW.footer}><Button size="sm" onClick={save} disabled={pending || staff.length === 0}>{pending ? "Saving…" : "Add availability"}</Button></div>}
      {entries.length === 0 ? (
        <SettingsEmptyState>No shifts are set. Automatic assignment will leave conversations unassigned until a working shift exists.</SettingsEmptyState>
      ) : (
        <ul className="divide-y divide-border/20">
          {entries.map((entry) => (
            <li key={entry.id} className={`${UI_ROW.split} py-2.5`}>
              <div className={`${UI_STACK.xxs} min-w-0`}>
                <span className={UI_TEXT.bodyStrong}>{nameFor(entry.staffId)}</span>
                <span className={UI_TEXT.meta}>{entry.kind === "SHIFT" ? "Working shift" : "Leave"} · {localTime(entry.startsAt)} – {localTime(entry.endsAt)}</span>
              </div>
              {canEdit && (
                <Button variant="ghost" size="icon" onClick={() => remove(entry.id)} disabled={pending} aria-label={`Remove availability for ${nameFor(entry.staffId)}`}>
                  <Trash2 className={UI_ICON.sm} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </SettingsGroup>
  );
}
