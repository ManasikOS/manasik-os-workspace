"use client";

import { PermissionDenied } from "@/app/(main)/departure-groups/components/status-badges";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Button } from "@/components/ui/button";
import {
  DetailSection,
  Field as DetailField,
  FieldGrid,
} from "@/components/shared/detail-field";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { toast } from "@/components/ui/toast";
import React, { useState } from "react";

import type { PilgrimCapabilities } from "@/lib/access/pilgrims-access";
import type { PilgrimRow } from "@/lib/types/pilgrims";
import { updatePersonalDetailsAction, updatePilgrimConsentAction } from "../../../actions";
import ConsentCard from "@/components/shared/consent-card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";

function InputField({
  label,
  value,
  onChange,
  disabled,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  type?: string;
}) {
  const Control = type === "tel" ? PhoneInput : InputGroupInput;
  return (
    <InputGroup>
        <InputGroupAddon align={"block-start"}>
          <InputGroupText>{label}</InputGroupText>
        </InputGroupAddon>
        <Control
          aria-label={label}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      </InputGroup>
  );
}

export default function PersonalTab({
  person,
  can,
}: {
  person: PilgrimRow;
  can: PilgrimCapabilities;
}) {
  const say = useDataLabel();
  const [form, setForm] = useState({
    fullName: person.full_name,
    preferredName: person.preferred_name ?? "",
    dateOfBirth: person.date_of_birth ?? "",
    nationality: person.nationality,
    nationalId: person.national_id ?? "",
    countryOfResidence: person.country_of_residence,
    city: person.city,
    preferredLanguage: person.preferred_language,
    whatsappNumber: person.whatsapp_number,
    mobileNumber: person.mobile_number ?? "",
    email: person.email ?? "",
    passportNumber: person.passport_number ?? "",
    passportExpiry: person.passport_expiry ?? "",
    emergencyContactName: person.emergency_contact_name ?? "",
    emergencyContactRelationship: person.emergency_contact_relationship ?? "",
    emergencyContactPhone: person.emergency_contact_phone ?? "",
    emergencyContactAltPhone: person.emergency_contact_alt_phone ?? "",
  });
  const [saving, setSaving] = useState(false);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    setSaving(true);
    const result = await updatePersonalDetailsAction({
      pilgrimId: person.id,
      ...form,
    });
    setSaving(false);
    if (!result.ok) {
      toast.add({ title: say("Could not save"), description: result.error });
      return;
    }
    toast.add({ title: say("Personal details updated") });
  };

  if (!can.editPersonalDetails) {
    return (
      <div className={UI_STACK.page}>
        <DetailSection title={say("Core Details")}>
          <FieldGrid>
            <DetailField label={say("Full name")} value={person.full_name} />
            <DetailField label={say("City")} value={person.city} />
            <DetailField label={say("WhatsApp")} value={person.whatsapp_number} />
            <DetailField label={say("Email")} value={person.email} />
          </FieldGrid>
        </DetailSection>
        <ConsentCard
          consentStatus={person.consent_status}
          consentSource={person.consent_source}
          consentAt={person.consent_at}
          doNotContact={person.do_not_contact}
          contactableChannels={person.contactable_channels}
          canManage={false}
        />
        <PermissionDenied what="Editing personal details" />
      </div>
    );
  }

  return (
    <div className={UI_STACK.page}>
      <DetailSection title={say("Core Details")}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InputField
            label={say("Full name *")}
            value={form.fullName}
            onChange={set("fullName")}
          />
          <InputField
            label={say("Preferred name")}
            value={form.preferredName}
            onChange={set("preferredName")}
          />
          <InputField
            label={say("Date of birth")}
            type="date"
            value={form.dateOfBirth}
            onChange={set("dateOfBirth")}
          />
          <InputField
            label={say("Nationality")}
            value={form.nationality}
            onChange={set("nationality")}
          />
          <InputField
            label={say("National ID / NIC")}
            value={form.nationalId}
            onChange={set("nationalId")}
          />
          <InputField
            label={say("Country of residence")}
            value={form.countryOfResidence}
            onChange={set("countryOfResidence")}
          />
          <InputField label={say("City")} value={form.city} onChange={set("city")} />
          <InputField
            label={say("Preferred language")}
            value={form.preferredLanguage}
            onChange={set("preferredLanguage")}
          />
        </div>
      </DetailSection>

      <DetailSection title={say("Contact Details")}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InputField
            label={say("WhatsApp number *")}
            value={form.whatsappNumber}
            onChange={set("whatsappNumber")}
            type="tel"
          />
          <InputField
            label={say("Mobile number")}
            value={form.mobileNumber}
            onChange={set("mobileNumber")}
            type="tel"
          />
          <InputField label={say("Email")} value={form.email} onChange={set("email")} />
        </div>
      </DetailSection>

      {can.viewPassportAndIdentity && (
        <DetailSection title={say("Passport")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              label={say("Passport number")}
              value={form.passportNumber}
              onChange={set("passportNumber")}
            />
            <InputField
              label={say("Passport expiry")}
              type="date"
              value={form.passportExpiry}
              onChange={set("passportExpiry")}
            />
          </div>
        </DetailSection>
      )}

      {can.viewEmergencyContact && (
        <DetailSection title={say("Emergency Contact")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              label={say("Emergency contact name *")}
              value={form.emergencyContactName}
              onChange={set("emergencyContactName")}
            />
            <InputField
              label={say("Relationship *")}
              value={form.emergencyContactRelationship}
              onChange={set("emergencyContactRelationship")}
            />
            <InputField
              label={say("WhatsApp / phone *")}
              value={form.emergencyContactPhone}
              onChange={set("emergencyContactPhone")}
              type="tel"
            />
            <InputField
              label={say("Alternate number")}
              value={form.emergencyContactAltPhone}
              onChange={set("emergencyContactAltPhone")}
              type="tel"
            />
          </div>
        </DetailSection>
      )}

      <ConsentCard
        consentStatus={person.consent_status}
        consentSource={person.consent_source}
        consentAt={person.consent_at}
        doNotContact={person.do_not_contact}
        contactableChannels={person.contactable_channels}
        canManage
        onSave={(input) => updatePilgrimConsentAction({ pilgrimId: person.id, ...input })}
      />

      <div className="flex justify-end">
        <Button
          onClick={save}
          disabled={
            saving || !form.fullName.trim() || !form.whatsappNumber.trim()
          }
        >
          {saving ? say("Saving…") : say("Save Changes")}
        </Button>
      </div>

      <p className={UI_TEXT.meta}>
        {say("Sensitive information — passport, medical notes, identity documents, payment data — is visible only to Admin, Visa, Operations and Finance where relevant.")}
      </p>
    </div>
  );
}
