"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { PhoneInput } from "@/components/ui/phone-input";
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
  const td = useTranslations("pilgrims");
  const say = useDataLabel();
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
      setError(result.error ?? say("Could not create the pilgrim record."));
      return;
    }
    toast.add({
      title: say("Pilgrim record created"),
      description: td("added", { name: fullName }),
    });
    reset();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={`${UI_DIALOG.md} gap-4`}>
        <DialogHeader className="gap-2">
          <DialogTitle>{say("Add Pilgrim")}</DialogTitle>
          <DialogDescription>
            {say("Standalone record for walk-ins or migrations. Booking-linked pilgrims are created automatically.")}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("Full name")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label={say("Full name")}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={say("Mohamed")}
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("WhatsApp / mobile")}</InputGroupText>
            </InputGroupAddon>
            <PhoneInput
              aria-label={say("WhatsApp / mobile")}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="77 123 4567"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("Passport number")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label={say("Passport number")}
              value={passport}
              onChange={(e) => setPassport(e.target.value)}
              placeholder="N1234567"
            />
          </InputGroup>
          <InputGroup>
            <InputGroupAddon align={"block-start"}>
              <InputGroupText>{say("City")}</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-label={say("City")}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={say("Colombo")}
            />
          </InputGroup>
          {error && (
            <p role="alert" className={UI_TEXT.error}>
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {say("Cancel")}
          </Button>
          <Button
            onClick={submit}
            disabled={submitting || !fullName.trim() || !whatsapp.trim()}
          >
            {submitting ? say("Creating…") : say("Create Pilgrim")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
