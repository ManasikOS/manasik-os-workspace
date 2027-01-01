"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { PhoneInput } from "@/components/ui/phone-input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { AgencySettingsRow, PortalFlags } from "@/lib/types/settings";

import { updateBrandingSettingsAction } from "../actions";
import { Field } from "../components/field";
import { SectionShell } from "../components/section-shell";
import { LogoUpload } from "./logo-upload";
import { PortalFlagsCard } from "./portal-flags-card";
import { SettingsGroup } from "../components/settings-group";
import {
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsError } from "../components/settings-error";

export function BrandingForm({
  settings,
  logoUrl,
  canEdit,
}: {
  settings: AgencySettingsRow;
  logoUrl: string | null;
  canEdit: boolean;
}) {
  const [logoPath, setLogoPath] = useState(settings.logo_path ?? "");
  const [currentLogoUrl, setCurrentLogoUrl] = useState(logoUrl);
  const [primaryColour, setPrimaryColour] = useState(
    settings.portal_primary_colour,
  );
  const [secondaryColour, setSecondaryColour] = useState(
    settings.portal_secondary_colour ?? "",
  );
  const [welcomeMessage, setWelcomeMessage] = useState(
    settings.portal_welcome_message ?? "",
  );
  const [supportWhatsapp, setSupportWhatsapp] = useState(
    settings.portal_support_whatsapp ?? "",
  );
  const [supportEmail, setSupportEmail] = useState(
    settings.portal_support_email ?? "",
  );
  const [websiteUrl, setWebsiteUrl] = useState(settings.website_url ?? "");
  const [termsUrl, setTermsUrl] = useState(settings.terms_url ?? "");
  const [invoiceFooter, setInvoiceFooter] = useState(settings.invoice_footer);
  const [portalFlags, setPortalFlags] = useState<PortalFlags>(
    settings.portal_flags,
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const setPortalFlag = (key: keyof PortalFlags, next: boolean) =>
    setPortalFlags((prev) => ({ ...prev, [key]: next }));

  const save = async () => {
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    const result = await updateBrandingSettingsAction({
      logoPath,
      portalPrimaryColour: primaryColour,
      portalSecondaryColour: secondaryColour,
      portalWelcomeMessage: welcomeMessage,
      portalSupportWhatsapp: supportWhatsapp,
      portalSupportEmail: supportEmail,
      websiteUrl,
      termsUrl,
      invoiceFooter,
      portalFlags,
    });

    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Could not save Branding settings.");
      setFieldErrors(result.fieldErrors ?? {});
      return;
    }

    toast.add({ title: "Branding settings saved" });
  };

  return (
    <SectionShell
      section="branding"
      footer={
        canEdit && (
          <>
            <SettingsError className="mr-auto">{error}</SettingsError>
            <Button onClick={save} disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" />} Save Changes
            </Button>
          </>
        )
      }
    >
      <SettingsGroup title="Identity">
        <div className={UI_STACK.field}>
          <span className={UI_TEXT.labelMuted}>Agency logo</span>
          <div>
            <LogoUpload
              logoUrl={currentLogoUrl}
              canEdit={canEdit}
              onUploaded={(path, url) => {
                setLogoPath(path);
                setCurrentLogoUrl(url);
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 @xl/settings:grid-cols-2 gap-3">
          <Field
            label="Portal Primary Colour"
            error={fieldErrors.portalPrimaryColour}
          >
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Choose portal primary colour"
                value={primaryColour}
                onChange={(e) => setPrimaryColour(e.target.value)}
                disabled={!canEdit}
                className="size-8 shrink-0 rounded-sm border border-input bg-transparent cursor-pointer disabled:cursor-not-allowed"
              />
              <InputGroupInput
                aria-label="Portal primary colour"
                value={primaryColour}
                onChange={(e) => setPrimaryColour(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </Field>
          <Field
            label="Secondary Colour"
            error={fieldErrors.portalSecondaryColour}
          >
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Choose portal secondary colour"
                value={secondaryColour || "#000000"}
                onChange={(e) => setSecondaryColour(e.target.value)}
                disabled={!canEdit}
                className="size-8 shrink-0 rounded-sm border border-input bg-transparent cursor-pointer disabled:cursor-not-allowed"
              />
              <InputGroupInput
                aria-label="Portal secondary colour"
                value={secondaryColour}
                onChange={(e) => setSecondaryColour(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </Field>
        </div>

        <div>
          <Field label="Portal Welcome Message">
            <InputGroupTextarea
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              placeholder="Assalamu Alaikum. Welcome to Royal Fathima Travels."
              disabled={!canEdit}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 @xl/settings:grid-cols-2 gap-3">
          <Field label="Portal Support WhatsApp">
            <PhoneInput
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
          <Field
            label="Portal Support Email"
            error={fieldErrors.portalSupportEmail}
          >
            <InputGroupInput
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
          <Field label="Website URL" error={fieldErrors.websiteUrl}>
            <InputGroupInput
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
          <Field label="Terms URL" error={fieldErrors.termsUrl}>
            <InputGroupInput
              value={termsUrl}
              onChange={(e) => setTermsUrl(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
        </div>

        <div>
          <Field label="Invoice Footer">
            <InputGroupTextarea
              value={invoiceFooter}
              onChange={(e) => setInvoiceFooter(e.target.value)}
              disabled={!canEdit}
            />
          </Field>
        </div>
      </SettingsGroup>

      <PortalFlagsCard
        flags={portalFlags}
        onChange={setPortalFlag}
        canEdit={canEdit}
      />
    </SectionShell>
  );
}
