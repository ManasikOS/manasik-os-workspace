"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Field, SelectMenu } from "@/components/shared/form-field";
import { ButtonGroup } from "@/components/ui/button-group";
import { InputGroupInput } from "@/components/ui/input-group";

import type { LeadContactChannel } from "../../types";
import { CONTACT_CHANNEL_LABELS } from "../../utils";

interface LeadContactInfoProps {
  fullName: string;
  onFullNameChange: (value: string) => void;
  mobile: string;
  onMobileChange: (value: string) => void;
  email: string;
  onEmailChange: (value: string) => void;
  city: string;
  onCityChange: (value: string) => void;
  preferredLanguage: string;
  onPreferredLanguageChange: (value: string) => void;
  preferredChannel: LeadContactChannel;
  onPreferredChannelChange: (value: LeadContactChannel) => void;
  errors: Record<string, string>;
}

const CONTACT_CHANNELS: LeadContactChannel[] = [
  "WHATSAPP",
  "CALL",
  "EMAIL",
  "SMS",
  "IN_PERSON",
];

const CITIES = [
  "Colombo",
  "Kandy",
  "Galle",
  "Dehiwala",
  "Kalutara",
  "Gampaha",
  "Negombo",
  "Beruwala",
  "Puttalam",
  "Mannar",
  "Batticaloa",
  "Trincomalee",
  "Jaffna",
  "Kurunegala",
  "Matale",
  "Other",
];

const LANGUAGES = ["English", "Sinhala", "Tamil", "Not specified"];

export default function LeadContactInfo({
  fullName,
  onFullNameChange,
  mobile,
  onMobileChange,
  email,
  onEmailChange,
  city,
  onCityChange,
  preferredLanguage,
  onPreferredLanguageChange,
  preferredChannel,
  onPreferredChannelChange,
  errors,
}: LeadContactInfoProps) {
  const say = useDataLabel();
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <Field label={say("Full name")} required error={errors.fullName}>
        <InputGroupInput
          id="lead-name"
          aria-label={say("Full name")}
          aria-invalid={errors.fullName ? true : undefined}
          autoComplete="name"
          placeholder="e.g. Mohamed Afras"
          value={fullName}
          onChange={(event) => onFullNameChange(event.target.value)}
        />
      </Field>

      <Field label={say("WhatsApp / mobile number")} required error={errors.mobile}>
        <ButtonGroup className="w-full">
          <InputGroupInput
            value="+94"
            readOnly
            tabIndex={-1}
            aria-label={say("Country code")}
            className="flex-1"
          />
          <InputGroupInput
            id="lead-mobile"
            aria-label={say("WhatsApp or mobile number")}
            aria-invalid={errors.mobile ? true : undefined}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="77 123 4567"
            value={mobile}
            onChange={(event) => onMobileChange(event.target.value)}
            className="flex-6 tabular-nums"
          />
        </ButtonGroup>
      </Field>

      <Field label={say("Email address")} error={errors.email}>
        <InputGroupInput
          id="lead-email"
          aria-label={say("Email address")}
          aria-invalid={errors.email ? true : undefined}
          type="email"
          autoComplete="email"
          placeholder="e.g. afras@gmail.com"
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
        />
      </Field>

      <Field label={say("City / branch")}>
        <SelectMenu
          label={say("City / branch")}
          value={city}
          options={CITIES.map((option) => ({ value: option, label: option }))}
          onChange={onCityChange}
        />
      </Field>

      <Field label={say("Preferred contact channel")}>
        <SelectMenu
          label={say("Preferred contact channel")}
          value={preferredChannel}
          options={CONTACT_CHANNELS.map((channel) => ({
            value: channel,
            label: CONTACT_CHANNEL_LABELS[channel],
          }))}
          onChange={(value) => onPreferredChannelChange(value as LeadContactChannel)}
        />
      </Field>

      <Field label={say("Preferred language")}>
        <SelectMenu
          label={say("Preferred language")}
          value={preferredLanguage}
          options={LANGUAGES.map((option) => ({ value: option, label: option }))}
          onChange={onPreferredLanguageChange}
        />
      </Field>
    </div>
  );
}
