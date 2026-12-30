"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import React, { useState } from "react";

import { UI_DIALOG, UI_STACK, UI_TEXT } from "@/design-tokens";
import { usePilgrims } from "../pilgrims-store";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";

/**
 * Manual "Add Pilgrim" — for walk-ins, data migration and corrections. Most
 * pilgrims arrive automatically from a Booking; this creates a standalone
 * person record only (see `createPilgrimAction`).
 */
export default function AddPilgrimDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createPilgrim } = usePilgrims();
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [passport, setPassport] = useState("");
  const [city, setCity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setFullName("");
    setWhatsapp("");
    setPassport("");
    setCity("");
    setError(null);
  };

  const submit = async () => {
    setSubmitting(true);
    const result = await createPilgrim({
      fullName,
      whatsappNumber: whatsapp,
      passportNumber: passport,
      city,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Could not create the pilgrim record.");
      return;
    }
    toast.add({
      title: "Pilgrim record created",
      description: `${fullName} has been added.`,
    });
    reset();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={`${UI_DIALOG.md} gap-4`}>
        <DialogHeader className="gap-2">
          <DialogTitle>Add Pilgrim</DialogTitle>
          <DialogDescription>
            Creates a standalone traveller record for walk-ins, data migration,
            or corrections. A pilgrim linked to a booking is created
            automatically from Departure Groups.
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>Full name</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Mohamed"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>WhatsApp / mobile</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label="WhatsApp / mobile"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="77 123 4567"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>Passport number</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Passport number"
              value={passport}
              onChange={(e) => setPassport(e.target.value)}
              placeholder="N1234567"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>City</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Colombo"
            />
          </InputGroup>
          {error && <p role="alert" className={UI_TEXT.error}>{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={submitting || !fullName.trim() || !whatsapp.trim()}
          >
            {submitting ? "Creating…" : "Create Pilgrim"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
