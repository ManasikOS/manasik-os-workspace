"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import {
  type StaffRole,
} from "@/lib/access/departure-groups-access";
import { assignRoomSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { CheckCircle2, Loader2, LockOpen, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { assignPilgrimToRoomAction, unlockRoomAssignmentAction } from "../../actions";
import type {
  DepartureGroupAccommodation,
  DepartureGroupManifestRow,
  RoomType,
} from "../../types";
import { ROOM_TYPE_LABELS } from "../../utils";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface AssignRoomDialogProps {
  accommodations: DepartureGroupAccommodation[];
  manifest: DepartureGroupManifestRow[];
  departureGroupId: string;
  initialPilgrimId?: string | null;
  role: StaffRole;
  open: boolean;
  onClose: () => void;
}

const CITY_LABELS: Record<string, string> = {
  MAKKAH: "Makkah",
  MADINAH: "Madinah",
  MINA: "Mina",
  ARAFAT: "Arafat",
  OTHER: "Other",
};

interface RoomOption {
  id: string;
  accommodationId: string;
  label: string;
  remaining: number;
  roomType: RoomType;
}

/**
 * Assigns pilgrims to rooms one at a time, staying open between assignments
 * so an operator can work through the whole unassigned list in one sitting.
 * Each successful assignment refreshes the underlying manifest/room data through the
 * action's revalidation, which flows back down into this dialog's props.
 */
const AssignRoomDialog = ({
  accommodations,
  manifest,
  departureGroupId,
  initialPilgrimId,
  role,
  open,
  onClose,
}: AssignRoomDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justAssigned, setJustAssigned] = useState<string[]>([]);

  // "Unassigned" here means "no room anywhere yet" — a reasonable default
  // list to start from, though any pilgrim can be picked (see `assignable`).
  const unassigned = manifest.filter(
    (row) => row.roomAssignmentStatus === "UNASSIGNED",
  );
  const locked = manifest.filter((row) => row.roomAssignmentStatus === "LOCKED");
  // A pilgrim holds one room per accommodation — Makkah and Madinah at once
  // — so picking one who already has a room here is only a *move* when the
  // target room is in the SAME accommodation as their existing one (see
  // `isMove` below); otherwise it's a second, simultaneous assignment.
  const assignable = manifest.filter(
    (row) => row.roomAssignmentStatus !== "LOCKED",
  );

  const roomOptions: RoomOption[] = accommodations.flatMap((accommodation) =>
    accommodation.rooms
      .filter((room) => room.assignedPilgrimCount < room.occupancyCapacity)
      .map((room) => ({
        id: room.id,
        accommodationId: accommodation.id,
        label: td("roomOption", { city: say(CITY_LABELS[accommodation.city] ?? accommodation.city), hotel: accommodation.hotelName, room: room.roomNumber ?? "—", type: say(room.roomType), free: room.occupancyCapacity - room.assignedPilgrimCount }),
        remaining: room.occupancyCapacity - room.assignedPilgrimCount,
        roomType: room.roomType,
      })),
  );

  const [pilgrimId, setPilgrimId] = useState(initialPilgrimId ?? unassigned[0]?.id ?? "");
  const [roomId, setRoomId] = useState("");

  // "Assigned this session" is exactly that. The dialog stays mounted between
  // opens, so without this it would still be listing work done an hour ago.
  useResetOnOpen(open, "", () => {
    setJustAssigned([]);
    setError(null);
    setPilgrimId(initialPilgrimId ?? "");
    setRoomId("");
  });

  // Keep the pickers pointed at a still-valid option as the lists shrink.
  // Defaults to someone who still needs a room, but any assignable pilgrim
  // (including an already-roomed one, for a move) can be picked instead.
  const selectedPilgrim =
    assignable.find((row) => row.id === pilgrimId) ??
    unassigned[0] ??
    assignable[0] ??
    null;
  const selectedRoom =
    roomOptions.find((room) => room.id === roomId) ??
    (initialPilgrimId && selectedPilgrim?.id === initialPilgrimId
      ? roomOptions.find((room) => !selectedPilgrim.roomAssignments.some(
          (assignment) => assignment.accommodationId === room.accommodationId,
        )) ?? null
      : roomOptions[0] ?? null);
  // Only a room the pilgrim already holds in the SAME accommodation counts
  // as "the room being replaced" — a room they hold in a different city is a
  // separate, simultaneous assignment and is left untouched either way.
  const existingAssignmentHere = selectedPilgrim?.roomAssignments.find(
    (a) => a.accommodationId === selectedRoom?.accommodationId,
  );
  const isMove = Boolean(
    existingAssignmentHere && existingAssignmentHere.roomId !== selectedRoom?.id,
  );

  const submit = () => {
    setError(null);
    if (!selectedPilgrim || !selectedRoom) {
      setError(say("Pick a pilgrim and a room."));
      return;
    }

    const payload = {
      departureGroupId,
      pilgrimId: selectedPilgrim.id,
      roomId: selectedRoom.id,
    };

    const check = assignRoomSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("That assignment is not valid."));
      return;
    }

    startTransition(async () => {
      const result = await assignPilgrimToRoomAction(check.data);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setJustAssigned((prev) => [
        td("assignedTo", { pilgrim: result.pilgrimName, room: result.roomLabel }),
        ...prev,
      ]);
      setPilgrimId("");
      setRoomId("");
    });
  };

  const unlock = (pilgrimId: string) => {
    setError(null);
    setUnlockingId(pilgrimId);
    startTransition(async () => {
      const result = await unlockRoomAssignmentAction({
        departureGroupId,
        pilgrimId,
      });
      setUnlockingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.lg}>
        <DialogHeader>
          <DialogTitle>{say("Assign Rooms Manually")}</DialogTitle>
          <DialogDescription>
            {unassigned.length}{" "}{say("pilgrim")}{unassigned.length === 1 ? "" : "s"}{" "}{say("still have no room anywhere. A pilgrim can hold one room per hotel — pick someone who already has a Makkah room to also give them a Madinah one; picking a room in the SAME hotel they're already in moves them instead.")}
          </DialogDescription>
        </DialogHeader>

        {locked.length > 0 && can.unlockRoomAssignments && (
          <div className={`${UI_STACK.field} rounded-sm bg-muted/40 px-3 py-2.5 max-h-32 overflow-y-auto custom-scroll`}>
            <span className={UI_TEXT.caption}>
              {say("Locked — cannot be reassigned until unlocked")}
            </span>
            {locked.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-2 text-xs text-foreground"
              >
                <span>
                  {row.fullName}{" "}
                  <span className={UI_TEXT.caption}>
                    {row.roomLabel ?? "—"}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={isPending && unlockingId === row.id}
                  onClick={() => unlock(row.id)}
                >
                  {isPending && unlockingId === row.id ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <LockOpen className={UI_ICON.sm} />
                  )}
                  {say("Unlock")}
                </Button>
              </div>
            ))}
          </div>
        )}

        {assignable.length === 0 ? (
          <div className={`flex items-center gap-2 text-sm ${TONE_TEXT.success}`}>
            <CheckCircle2 className={UI_ICON.md} />
            {say("Every pilgrim has a room.")}
          </div>
        ) : roomOptions.length === 0 ? (
          <p className={UI_TEXT.bodyMuted}>
            {say("No rooms have free capacity right now.")}
          </p>
        ) : (
          <div className={UI_STACK.card}>
            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>{say("Pilgrim")}</span>
              <DropdownMenu>
                <DropdownMenuTrigger>
                  <InputGroup>
                    <InputGroupInput
                      readOnly
                      value={selectedPilgrim?.fullName ?? "Select a pilgrim"}
                    />
                  </InputGroup>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-72 max-h-64">
                  {assignable.map((row) => (
                    <DropdownMenuItem selected={pilgrimId === row.id} key={row.id} onClick={() => setPilgrimId(row.id)}>
                      {row.fullName}{" "}
                      <span className={`${UI_TEXT.caption} ml-1`}>
                        {row.roomAssignments.length > 0
                          ? td("currentlyIn", { rooms: row.roomAssignments.map((a) => `${say(CITY_LABELS[a.city] ?? a.city)} ${a.roomLabel}`).join(" · ") })
                          : row.bookingReference}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>{say("Room")}</span>
              <DropdownMenu>
                <DropdownMenuTrigger>
                  <InputGroup>
                    <InputGroupInput
                      readOnly
                      value={selectedRoom?.label ?? "Select a room"}
                    />
                  </InputGroup>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-72 max-h-64">
                  {roomOptions.map((room) => (
                    <DropdownMenuItem selected={roomId === room.id} key={room.id} onClick={() => setRoomId(room.id)}>
                      {say(room.label)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {isMove && selectedPilgrim && existingAssignmentHere && (
              <div className={`flex items-start gap-2 rounded-sm px-3 py-2 text-xs ${TONE_CLASS.info}`}>
                <TriangleAlert className={UI_ICON.lead} />
                <span>
                  {selectedPilgrim.fullName}{" "}{say("is currently in")}{" "}
                  {existingAssignmentHere.roomLabel}{" "}{say("at this hotel. This will move them out of it — a pilgrim can only hold one room per hotel. Any room they hold at a different hotel is unaffected.")}
                </span>
              </div>
            )}

            {selectedPilgrim &&
              selectedRoom &&
              selectedPilgrim.roomOccupancyType &&
              selectedPilgrim.roomOccupancyType !== selectedRoom.roomType && (
                <div className={`flex items-start gap-2 rounded-sm px-3 py-2 text-xs ${TONE_CLASS.warning}`}>
                  <TriangleAlert className={UI_ICON.lead} />
                  <span>
                    {selectedPilgrim.fullName}{" "}{say("is billed for")}{" "}
                    {say(ROOM_TYPE_LABELS[selectedPilgrim.roomOccupancyType])}{say(", but this room is")}{" "}{say(ROOM_TYPE_LABELS[selectedRoom.roomType])}{say(". You can still assign it — double check this is intended.")}
                  </span>
                </div>
              )}

            {error && (
              <div className={UI_FEEDBACK.errorBanner}>
                <TriangleAlert className={UI_ICON.lead} />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        {justAssigned.length > 0 && (
          <div className={`${UI_STACK.field} rounded-sm bg-muted/40 px-3 py-2.5 max-h-32 overflow-y-auto custom-scroll`}>
            <span className={UI_TEXT.caption}>
              {say("Assigned this session")}
            </span>
            {justAssigned.map((line, i) => (
              <div key={i} className="flex items-center gap-2 text-xs text-foreground">
                <Badge variant="outline" className="text-xs">
                  {i + 1}
                </Badge>
                {line}
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {say("Done")}
          </Button>
          {assignable.length > 0 && roomOptions.length > 0 && (
            <Button disabled={isPending} onClick={submit}>
              {isPending && <Loader2 className="animate-spin" />}
              {isMove ? say("Move") : say("Assign")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AssignRoomDialog;
