"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { EMAIL_DELIVERY_PROVIDER_PROFILES, type EmailDeliveryProviderId } from "@/lib/inbox/email-trust/provider-profiles";
import { TemplateList } from "../communications/template-list";
import { SectionShell } from "../components/section-shell";
import { SettingsGroup } from "../components/settings-group";
import { SelectDropdown } from "../components/select-dropdown";
import { getEmailSectionData, recheckEmailDomainAuthentication, runEmailDeliveryChecks, saveSmtpSettings, sendSmtpTestEmail } from "./actions";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsError } from "../components/settings-error";

type EmailData = Extract<Awaited<ReturnType<typeof getEmailSectionData>>, { ok: true }>;

const SMTP_ENCRYPTION_OPTIONS = [
  { value: "STARTTLS", label: "STARTTLS (usually port 587)" },
  { value: "TLS", label: "SSL/TLS (usually port 465)" },
];
const IMAP_ENCRYPTION_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "TLS", label: "SSL/TLS (usually port 993)" },
  { value: "STARTTLS", label: "STARTTLS (usually port 143)" },
];
const PROVIDER_OPTIONS = EMAIL_DELIVERY_PROVIDER_PROFILES.map(({ id, label }) => ({ value: id, label }));

export function EmailSettings({ initial }: { initial: EmailData }) {
  const [data, setData] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(Boolean(initial.smtp));
  const [testRecipient, setTestRecipient] = useState("");
  const [testMessage, setTestMessage] = useState("");
  const [testing, startTest] = useTransition();
  const [checkProvider, setCheckProvider] = useState<EmailDeliveryProviderId>("GENERIC");
  const [checkRecipient, setCheckRecipient] = useState("");
  const [checkMessage, setCheckMessage] = useState("");
  const [dkimSelector, setDkimSelector] = useState(initial.domainCheck?.dkim_selector ?? "");
  const [dnsMessage, setDnsMessage] = useState("");
  const [form, setForm] = useState({
    host: initial.smtp?.host ?? "", port: String(initial.smtp?.port ?? 587),
    security: initial.smtp?.security ?? "STARTTLS", username: initial.smtp?.username ?? "",
    password: "", fromName: initial.smtp?.from_name ?? "", fromEmail: initial.smtp?.from_email ?? "",
    replyTo: initial.smtp?.reply_to ?? "",
    imapHost: initial.smtp?.imap_host ?? "", imapPort: initial.smtp?.imap_port ? String(initial.smtp.imap_port) : "",
    imapSecurity: initial.smtp?.imap_security ?? "",
  });
  const fields = [
    ["host", "SMTP server", "smtp.example.com"], ["port", "Port", "587"],
    ["username", "Username", "you@example.com"], ["password", "Password", saved ? "Leave blank to keep saved password" : "SMTP password or app password"],
    ["fromName", "Sender name", "Royal Al-Fathima Travels"], ["fromEmail", "Sender email", "bookings@example.com"],
    ["replyTo", "Reply-to email (optional)", "support@example.com"],
  ] as const;
  const imapFields = [
    ["imapHost", "IMAP server (optional)", "imap.example.com"], ["imapPort", "IMAP port", "993"],
  ] as const;

  const connectionFieldsDisabled = !data.canEditSmtp || pending || testing || Boolean(data.smtpError);

  function selectProvider(value: string) {
    const provider = EMAIL_DELIVERY_PROVIDER_PROFILES.find(({ id }) => id === value);
    if (!provider) return;
    setCheckProvider(provider.id);
    if (provider.id !== "GENERIC") {
      setForm((previous) => ({
        ...previous,
        host: provider.smtp.host,
        port: String(provider.smtp.port),
        security: provider.smtp.security,
        imapHost: provider.imap.host,
        imapPort: String(provider.imap.port),
        imapSecurity: provider.imap.security,
      }));
    }
  }

  return <div className={`${UI_STACK.page} min-w-0`}>
    {data.canViewSmtp && <SectionShell section="email">
      <form onSubmit={event => {
        event.preventDefault(); setMessage("");
        startTransition(async () => {
          try {
            const result = await saveSmtpSettings(form);
            setMessage(result.ok ? "SMTP configuration saved." : result.error ?? "Could not save settings.");
            if (result.ok) { setSaved(true); setForm(previous => ({ ...previous, password: "" })); }
          } catch { setMessage("Could not save settings. Please try again."); }
        });
      }} className={UI_STACK.page}>
        <SettingsGroup title="Sending mail (SMTP)" description="Enter the settings from your email provider.">
          <SettingsError>{data.smtpError}</SettingsError>
          <fieldset disabled={connectionFieldsDisabled} className="grid grid-cols-1 gap-4 @xl/settings:grid-cols-2">
            {fields.map(([key, label, placeholder]) => <InputGroup key={key}>
              <InputGroupAddon align="block-start"><InputGroupText>{label}</InputGroupText></InputGroupAddon>
              <InputGroupInput id={`smtp-${key}`} aria-label={label} value={form[key]} placeholder={placeholder}
                type={key === "password" ? "password" : key === "port" ? "number" : key === "fromEmail" || key === "replyTo" ? "email" : "text"}
                autoComplete={key === "password" ? "new-password" : "off"}
                required={key !== "replyTo" && key !== "fromName" && (key !== "password" || !saved)}
                onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />
            </InputGroup>)}
            <SelectDropdown
              id="smtp-security"
              label="Encryption"
              value={form.security}
              options={SMTP_ENCRYPTION_OPTIONS}
              disabled={connectionFieldsDisabled}
              onChange={(security) => setForm((previous) => ({ ...previous, security: security as typeof form.security }))}
            />
          </fieldset>
        </SettingsGroup>
        <SettingsGroup title="Receiving mail (IMAP)" description="Enter an IMAP server to bring incoming mail into the Inbox using the same username and password.">
          <fieldset disabled={connectionFieldsDisabled} className="grid grid-cols-1 gap-4 @xl/settings:grid-cols-2">
            {imapFields.map(([key, label, placeholder]) => <InputGroup key={key}>
              <InputGroupAddon align="block-start"><InputGroupText>{label}</InputGroupText></InputGroupAddon>
              <InputGroupInput id={`smtp-${key}`} aria-label={label} value={form[key]} placeholder={placeholder}
                type={key === "imapPort" ? "number" : "text"} autoComplete="off"
                onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} />
            </InputGroup>)}
            <SelectDropdown
              id="smtp-imap-security"
              label="IMAP encryption"
              value={form.imapSecurity}
              options={IMAP_ENCRYPTION_OPTIONS}
              disabled={connectionFieldsDisabled}
              onChange={(imapSecurity) => setForm((previous) => ({ ...previous, imapSecurity }))}
            />
          </fieldset>
        </SettingsGroup>
        <p className={UI_TEXT.meta}>Passwords are encrypted. You can send a test email after saving.</p>
        {message && <p role="status" className={UI_TEXT.body}>{message}</p>}
        {data.canEditSmtp && <Button className="self-start max-sm:min-h-11" disabled={pending || testing || Boolean(data.smtpError)} type="submit">{pending ? "Saving…" : "Save SMTP settings"}</Button>}
      </form>
      {data.canEditSmtp && <form className="min-w-0" onSubmit={event => {
        event.preventDefault(); setTestMessage("");
        startTest(async () => {
          try {
            const result = await sendSmtpTestEmail(testRecipient);
            setTestMessage(result.ok ? result.message ?? "Test email accepted." : result.error ?? "Test email failed.");
          } catch { setTestMessage("Could not complete the test. Please try again."); }
        });
      }}>
        <SettingsGroup title="Test connection" description="Send a test email using your saved SMTP settings.">
          <InputGroup>
            <InputGroupAddon align="block-start"><InputGroupText>Recipient email</InputGroupText></InputGroupAddon>
            <InputGroupInput id="smtp-test-recipient" aria-label="Recipient email" type="email" required value={testRecipient}
              placeholder="you@example.com" disabled={testing || pending}
              onChange={event => setTestRecipient(event.target.value)} />
          </InputGroup>
          <Button type="submit" variant="outline" size="sm" className="self-start max-sm:min-h-11" disabled={testing || pending || !saved || Boolean(data.smtpError) || !testRecipient.trim()}>
            {testing ? "Sending test email…" : "Send test email"}
          </Button>
          {!saved && <p className={UI_TEXT.meta}>Save an SMTP configuration to enable testing.</p>}
          {testMessage && <p role="status" aria-live="polite" className={UI_TEXT.body}>{testMessage}</p>}
        </SettingsGroup>
      </form>}
      {data.canEditSmtp && <form className="min-w-0" onSubmit={event => {
        event.preventDefault(); setDnsMessage("");
        startTest(async () => { const result = await recheckEmailDomainAuthentication({ dkimSelector }); setDnsMessage(result.ok ? `SPF: ${result.data.spf}. DKIM: ${result.data.dkim}. DMARC: ${result.data.dmarc}.` : result.error); });
      }}>
        <SettingsGroup title="Domain authentication" description="Check your sender domain for SPF, DKIM and DMARC.">
          <InputGroup><InputGroupAddon align="block-start"><InputGroupText>DKIM selector</InputGroupText></InputGroupAddon><InputGroupInput aria-label="DKIM selector" required value={dkimSelector} placeholder="selector1" disabled={testing || pending} onChange={event => setDkimSelector(event.target.value)} /></InputGroup>
          {data.domainCheck && <p className={UI_TEXT.meta}>Last check: SPF {data.domainCheck.spf_state}, DKIM {data.domainCheck.dkim_state}, DMARC {data.domainCheck.dmarc_state}.</p>}
          <Button type="submit" variant="outline" size="sm" className="self-start max-sm:min-h-11" disabled={testing || pending || !dkimSelector.trim()}>{testing ? "Checking DNS…" : "Recheck DNS"}</Button>
          {dnsMessage && <p role="status" aria-live="polite" className={UI_TEXT.body}>{dnsMessage}</p>}
        </SettingsGroup>
      </form>}
      {data.canEditSmtp && <form className="min-w-0" onSubmit={event => {
        event.preventDefault(); setCheckMessage("");
        startTest(async () => {
          const result = await runEmailDeliveryChecks({ provider: checkProvider, recipient: checkRecipient });
          if (!result.ok) { setCheckMessage(result.error); return; }
          setCheckMessage(`SMTP: ${result.data.smtp}. IMAP: ${result.data.imap}. SMTP acceptance does not guarantee Inbox placement.`);
        });
      }}>
        <SettingsGroup title="Run email checks" description="Check SMTP and IMAP and send a test email.">
          <SelectDropdown
            label="Email provider"
            value={checkProvider}
            options={PROVIDER_OPTIONS}
            disabled={testing || pending}
            onChange={selectProvider}
          />
          <InputGroup><InputGroupAddon align="block-start"><InputGroupText>Test recipient</InputGroupText></InputGroupAddon><InputGroupInput aria-label="Test recipient" type="email" required value={checkRecipient} placeholder="you@example.com" disabled={testing || pending} onChange={event => setCheckRecipient(event.target.value)} /></InputGroup>
          <Button type="submit" variant="outline" size="sm" className="self-start max-sm:min-h-11" disabled={testing || pending || !saved || !checkRecipient.trim()}>{testing ? "Running checks…" : "Run checks"}</Button>
          {checkMessage && <p role="status" aria-live="polite" className={UI_TEXT.body}>{checkMessage}</p>}
        </SettingsGroup>
      </form>}
    </SectionShell>}
    <TemplateList templates={data.templates} canEdit={data.canEditTemplates} scopedRole={data.scopedRole} emailOnly emailSection={!data.canViewSmtp}
      onReload={() => startTransition(async () => {
        const next = await getEmailSectionData();
        if (next.ok) setData(next);
      })} />
  </div>;
}
